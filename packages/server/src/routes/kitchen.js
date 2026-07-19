/**
 * routes/kitchen.js —— 后厨端：口令登录 + 订单看板 + 状态流转 + 营业统计
 *
 * 所有路由（除 /login 外）都需要 cookie 校验。
 */

import { Router } from 'express';
import { getDb } from '../db.js';
import { createLoginLimiter } from '../rateLimit.js';
import { hub } from '../sseHub.js';
import { KITCHEN_CHANNEL, guestChannel } from './sse.js';
import {
  isKitchenAuthed,
  issueKitchenSession,
  clearKitchenSession,
  safeEqual,
  setOrderStatus,
  formatOrder,
  getOrderItems,
  formatOrders,
  clientIp,
  startOfLocalDay,
  HttpError,
} from '../util.js';

const router = Router();

const PASSPHRASE = process.env.KITCHEN_PASSPHRASE || 'rusty-lake-1932';

/* 后厨登录限流器：按 IP 防爆破（5 次失败起锁，指数退避到 60s 上限） */
const loginLimiter = createLoginLimiter({
  maxFailures: 5,
  baseLockMs: 5000,
  maxLockMs: 60000,
});

/* ---------- 登录 / 登出 / 会话检查 ---------- */

/** POST /api/kitchen/login  body: { passphrase } */
router.post('/login', (req, res) => {
  const ip = clientIp(req);

  // 先查限流：锁定中直接拒
  const { allowed, retryAfter } = loginLimiter.check(ip);
  if (!allowed) {
    res.set('Retry-After', String(Math.ceil(retryAfter / 1000)));
    throw new HttpError(429, `尝试过于频繁，请 ${Math.ceil(retryAfter / 1000)} 秒后再试`);
  }

  const { passphrase } = req.body || {};
  if (!passphrase) throw new HttpError(400, '请输入口令');
  if (!safeEqual(passphrase, PASSPHRASE)) {
    loginLimiter.recordFailure(ip);
    throw new HttpError(401, '口令错误');
  }
  // 成功：清空失败计数
  loginLimiter.recordSuccess(ip);
  issueKitchenSession(res);
  res.json({ ok: true });
});

/** POST /api/kitchen/logout */
router.post('/logout', (req, res) => {
  clearKitchenSession(req, res);
  res.json({ ok: true });
});

/** GET /api/kitchen/session —— 检查是否已登录 */
router.get('/session', (req, res) => {
  res.json({ authed: isKitchenAuthed(req) });
});

/* ---------- 以下路由全部需要登录 ---------- */
router.use((req, _res, next) => {
  if (!isKitchenAuthed(req)) throw new HttpError(401, '请先登录后厨');
  next();
});

/**
 * GET /api/kitchen/tickets —— 活跃订单（pending+cooking+ready）
 * 默认按创建时间升序（FIFO）
 */
router.get('/tickets', (req, res) => {
  const db = getDb();
  const orders = db
    .prepare(
      `SELECT * FROM orders
       WHERE status IN ('pending','cooking','ready')
       ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'cooking' THEN 1 WHEN 'ready' THEN 2 END,
                created_at ASC`,
    )
    .all();
  res.json(formatOrders(orders));
});

/**
 * GET /api/kitchen/orders —— 全部订单（含已送达/已取消）
 * ?status=&limit=&offset=&date=YYYY-MM-DD
 */
router.get('/orders', (req, res) => {
  const db = getDb();
  const where = [];
  const params = {};
  if (req.query.status) {
    where.push('status = @status');
    params.status = req.query.status;
  }
  if (req.query.date) {
    // date 当天 00:00 ~ 次日 00:00（本地时间戳）
    const parts = String(req.query.date).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!parts) throw new HttpError(400, 'date 格式应为 YYYY-MM-DD');
    const start = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])).getTime();
    const end = start + 86400000;
    where.push('created_at >= @start AND created_at < @end');
    params.start = start;
    params.end = end;
  }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const limit = Math.min(200, Number(req.query.limit) || 100);
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const orders = db
    .prepare(`${whereSql} ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`.replace(/^/, 'SELECT * FROM orders '))
    .all(params);
  const total = db.prepare(`SELECT COUNT(*) AS n FROM orders ${whereSql}`).get(params).n;
  res.json({ total, items: formatOrders(orders) });
});

/** PATCH /api/kitchen/tickets/:id/status  body: { status } */
router.patch('/tickets/:id/status', (req, res) => {
  const db = getDb();
  const { status } = req.body || {};
  const ALLOWED = ['pending', 'cooking', 'ready', 'served', 'cancelled'];
  if (!ALLOWED.includes(status)) throw new HttpError(400, '未知状态');
  const order = setOrderStatus(req.params.id, status);
  const formatted = formatOrder(order, getOrderItems(order.id));

  // 实时推送：后厨看板刷新该单；住客本会话收到状态变化
  hub.publish(KITCHEN_CHANNEL, { event: 'order:update', data: formatted });
  if (order.session_id) {
    hub.publish(guestChannel(order.session_id), { event: 'order:status', data: formatted });
  }

  res.json(formatted);
});

/**
 * GET /api/kitchen/stats?range=today|week|month
 * 返回：订单数、营业额、各状态计数、热销菜 Top10
 */
router.get('/stats', (req, res) => {
  const db = getDb();
  const range = req.query.range || 'today';
  let start;
  const nowMs = Date.now();
  if (range === 'week') start = nowMs - 7 * 86400000;
  else if (range === 'month') start = nowMs - 30 * 86400000;
  // 今日：本地日历日 00:00，避免 UTC 日界偏移
  else start = startOfLocalDay();

  const summary = db
    .prepare(
      `SELECT
         COUNT(*) AS order_count,
         COALESCE(SUM(total), 0) AS revenue,
         SUM(CASE WHEN status='served' THEN 1 ELSE 0 END) AS served_count,
         SUM(CASE WHEN status='cancelled' THEN 1 ELSE 0 END) AS cancelled_count,
         SUM(CASE WHEN status IN ('pending','cooking','ready') THEN 1 ELSE 0 END) AS active_count
       FROM orders WHERE created_at >= ?`,
    )
    .get(start);

  const avgTicket = summary.order_count > 0 ? Math.round(summary.revenue / summary.order_count) : 0;

  // 热销菜 Top10（按数量）
  const topDishes = db
    .prepare(
      `SELECT dish_name AS name,
              SUM(qty) AS qty,
              SUM(subtotal) AS revenue
       FROM order_items
       WHERE order_id IN (SELECT id FROM orders WHERE created_at >= ? AND status != 'cancelled')
       GROUP BY dish_id
       ORDER BY qty DESC
       LIMIT 10`,
    )
    .bind(start)
    .all();

  // 各状态计数
  const statusBreakdown = db
    .prepare(
      `SELECT status, COUNT(*) AS n
       FROM orders WHERE created_at >= ?
       GROUP BY status`,
    )
    .all(start);

  res.json({
    range,
    start,
    end: nowMs,
    orderCount: summary.order_count,
    revenue: summary.revenue,
    avgTicket,
    servedCount: summary.served_count,
    cancelledCount: summary.cancelled_count,
    activeCount: summary.active_count,
    statusBreakdown: Object.fromEntries(statusBreakdown.map((r) => [r.status, r.n])),
    topDishes,
  });
});

export default router;
