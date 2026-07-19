/**
 * util.js —— 服务端通用工具
 */

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { getDb } from './db.js';

const SESSION_COOKIE = 'rl_session';
const KITCHEN_COOKIE = 'rl_kitchen';

/** 生成随机 token */
export function genToken(len = 24) {
  return randomBytes(len).toString('hex');
}

/** 当前毫秒时间戳 */
export function now() {
  return Date.now();
}

/**
 * 本地日历日 00:00:00 的时间戳（ms）
 * 避免 toISOString() 用 UTC 日界导致「今日」统计偏移
 */
export function startOfLocalDay(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/**
 * Cookie 公共选项
 * - 生产默认 secure（HTTPS）；开发 localhost 为 false
 * - COOKIE_SECURE=0/1 可强制覆盖
 */
export function cookieBaseOptions() {
  const forced = process.env.COOKIE_SECURE;
  const secure =
    forced === '1' || forced === 'true'
      ? true
      : forced === '0' || forced === 'false'
        ? false
        : process.env.NODE_ENV === 'production';
  return { httpOnly: true, secure, path: '/' };
}

/** 读取 cookie：优先 signedCookies（COOKIE_SECRET 已配置时），兼容旧的未签名 cookie */
function readCookie(req, name) {
  if (req.signedCookies && req.signedCookies[name]) return req.signedCookies[name];
  if (req.cookies && req.cookies[name]) return req.cookies[name];
  return undefined;
}

/** 生成订单号：RL + base36 时间戳后 6 位 + 2 位随机 */
export function genOrderId() {
  const t = Date.now().toString(36).toUpperCase().slice(-6);
  const r = randomBytes(2).toString('hex').toUpperCase().slice(0, 4);
  return `RL${t}${r}`;
}

/** 标准化房间号 */
export function normalizeRoom(room) {
  return String(room || '').trim().slice(0, 16);
}

/* ============================================================
 *  匿名会话管理（住客端，无登录）
 * ============================================================ */

const SESSION_TTL = 1000 * 60 * 60 * 24 * 30; // 30 天

/** 获取或创建会话（基于 cookie） */
export function getOrCreateSession(req, res) {
  const db = getDb();
  const token = readCookie(req, SESSION_COOKIE);
  if (token) {
    const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(token);
    if (row && now() - row.last_seen < SESSION_TTL) {
      db.prepare('UPDATE sessions SET last_seen = ? WHERE id = ?').run(now(), token);
      return row;
    }
  }
  // 新建
  const id = genToken();
  const t = now();
  db.prepare('INSERT INTO sessions (id, created_at, last_seen, room) VALUES (?, ?, ?, ?)').run(id, t, t, null);
  const expires = new Date(t + SESSION_TTL);
  res.cookie(SESSION_COOKIE, id, {
    ...cookieBaseOptions(),
    sameSite: 'lax',
    expires,
    signed: true,
  });
  return { id, created_at: t, last_seen: t, room: null };
}

export function updateSessionRoom(sessionId, room) {
  getDb().prepare('UPDATE sessions SET room = ? WHERE id = ?').run(room, sessionId);
}

/** 清理过期住客会话（启动时调用即可） */
export function purgeExpiredSessions() {
  const cutoff = now() - SESSION_TTL;
  const info = getDb().prepare('DELETE FROM sessions WHERE last_seen < ?').run(cutoff);
  return info.changes || 0;
}

/* ============================================================
 *  后厨口令登录
 * ============================================================ */

const KITCHEN_TTL = 1000 * 60 * 60 * (Number(process.env.SESSION_HOURS) || 12); // 默认 12 小时

/**
 * 校验口令并签发后厨 cookie
 * 使用 timing-safe compare 防止计时攻击
 * cookie 由 COOKIE_SECRET 签名（cookie-parser signed）
 */
export function issueKitchenSession(res) {
  const token = genToken(32);
  const t = now();
  // 内存态即可，不持久化（重启即失效，简单可靠）
  if (!globalThis.__rlKitchenSessions) globalThis.__rlKitchenSessions = new Map();
  // createdAt + lastSeen：鉴权时滑动续期，避免营业中途突然掉线
  globalThis.__rlKitchenSessions.set(token, { createdAt: t, lastSeen: t });
  const expires = new Date(t + KITCHEN_TTL);
  res.cookie(KITCHEN_COOKIE, token, {
    ...cookieBaseOptions(),
    sameSite: 'strict',
    expires,
    signed: true,
  });
  return token;
}

export function clearKitchenSession(req, res) {
  const token = readCookie(req, KITCHEN_COOKIE);
  if (token && globalThis.__rlKitchenSessions) {
    globalThis.__rlKitchenSessions.delete(token);
  }
  res.clearCookie(KITCHEN_COOKIE, { ...cookieBaseOptions(), sameSite: 'strict' });
}

export function isKitchenAuthed(req) {
  const token = readCookie(req, KITCHEN_COOKIE);
  if (!token || !globalThis.__rlKitchenSessions) return false;
  const session = globalThis.__rlKitchenSessions.get(token);
  if (!session) return false;
  const t = now();
  // 以 lastSeen 滑动过期；兼容旧会话只有 createdAt
  const anchor = session.lastSeen || session.createdAt;
  if (t - anchor > KITCHEN_TTL) {
    globalThis.__rlKitchenSessions.delete(token);
    return false;
  }
  session.lastSeen = t;
  return true;
}

/**
 * timing-safe 字符串比较
 * 对两端做 sha256 再 compare，避免「长度不等提前返回」的侧信道
 * （口令登录场景足够；不用于需要明文等长语义的场景）
 */
export function safeEqual(a, b) {
  const ha = createHash('sha256').update(String(a)).digest();
  const hb = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(ha, hb);
}

/* ============================================================
 *  订单状态机
 * ============================================================ */

const TRANSITIONS = {
  pending: ['cooking', 'cancelled'],
  cooking: ['ready', 'cancelled'],
  ready: ['served', 'cancelled'],
  served: [],
  cancelled: [],
};

export function canTransition(from, to) {
  return (TRANSITIONS[from] || []).includes(to);
}

/** 设置订单状态，自动填充时间戳 */
export function setOrderStatus(orderId, newStatus) {
  const db = getDb();
  const order = db.prepare('SELECT status FROM orders WHERE id = ?').get(orderId);
  if (!order) throw new HttpError(404, '订单不存在');
  if (!canTransition(order.status, newStatus)) {
    throw new HttpError(409, `不能从 ${order.status} 切换到 ${newStatus}`);
  }
  const t = now();
  const patch = { status: newStatus, updated_at: t };
  if (newStatus === 'cooking') patch.cooked_at = t;
  if (newStatus === 'ready') patch.ready_at = t;
  if (newStatus === 'served') patch.served_at = t;

  const sets = Object.keys(patch)
    .map((k) => `${k} = @${k}`)
    .join(', ');
  db.prepare(`UPDATE orders SET ${sets} WHERE id = @id`).run({ ...patch, id: orderId });
  return db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
}

/* ============================================================
 *  错误类
 * ============================================================ */
export class HttpError extends Error {
  constructor(status, message, detail) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

/** 统一错误处理中间件 */
export function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, detail: err.detail });
  }
  // 兜底：若 err 自带合法 status（如 404），尊重之
  if (err && typeof err.status === 'number' && err.status >= 400 && err.status < 600) {
    return res.status(err.status).json({ error: err.message || 'Error' });
  }
  console.error('[server] unhandled error:', err);
  res.status(500).json({ error: '服务器内部错误' });
}

/* ============================================================
 *  响应格式化
 * ============================================================ */

/** 把 DB 行拼成前端友好的菜品对象 */
export function formatDish(d) {
  return {
    id: d.id,
    name: d.name,
    category: d.category,
    price: d.price,
    tag: d.tag,
    icon: d.icon,
    desc: d.descp,
    story: d.story || null,
    secret: !!d.is_secret,
    sortOrder: d.sort_order,
    active: !!d.is_active,
  };
}

export function formatCategory(c) {
  const out = {
    key: c.key,
    label: c.label,
    subtitle: c.subtitle || '',
    sortOrder: c.sort_order,
    secret: !!c.is_secret,
  };
  // admin 列表可附带 dish_count
  if (c.dish_count !== undefined && c.dish_count !== null) {
    out.dishCount = Number(c.dish_count) || 0;
  }
  return out;
}

/** 桌位格式化 */
export function formatTable(t) {
  return {
    id: t.id,
    code: t.code,
    label: t.label || '',
    seats: t.seats,
    active: !!t.is_active,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
  };
}

/** 把订单 + 明细拼成完整对象 */
export function formatOrder(order, items) {
  return {
    id: order.id,
    room: order.room,
    status: order.status,
    total: order.total,
    note: order.note || null,
    createdAt: order.created_at,
    updatedAt: order.updated_at,
    cookedAt: order.cooked_at,
    readyAt: order.ready_at,
    servedAt: order.served_at,
    items: (items || []).map((it) => ({
      id: it.dish_id,
      name: it.dish_name,
      price: it.dish_price,
      qty: it.qty,
      subtotal: it.subtotal,
      note: it.note || null,
    })),
  };
}

/** 读取订单明细 */
export function getOrderItems(orderId) {
  return getDb().prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id').all(orderId);
}

/**
 * 批量读取多笔订单明细，避免 N+1
 * @param {string[]} orderIds
 * @returns {Map<string, object[]>} orderId → items
 */
export function getOrderItemsMap(orderIds) {
  const map = new Map();
  if (!orderIds || orderIds.length === 0) return map;
  for (const id of orderIds) map.set(id, []);

  // SQLite 变量上限约 999；订单列表一般远小于此，仍做分片
  const CHUNK = 200;
  const db = getDb();
  for (let i = 0; i < orderIds.length; i += CHUNK) {
    const chunk = orderIds.slice(i, i + CHUNK);
    const placeholders = chunk.map(() => '?').join(',');
    const rows = db
      .prepare(`SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id`)
      .all(...chunk);
    for (const row of rows) {
      const list = map.get(row.order_id);
      if (list) list.push(row);
    }
  }
  return map;
}

/** 订单列表 + 批量明细 → 前端友好对象数组 */
export function formatOrders(orders) {
  if (!orders || orders.length === 0) return [];
  const itemsMap = getOrderItemsMap(orders.map((o) => o.id));
  return orders.map((o) => formatOrder(o, itemsMap.get(o.id) || []));
}

/** 取客户端 IP：优先 X-Forwarded-For 第一段（需 trust proxy），否则 socket */
export function clientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length) {
    return xff.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}
