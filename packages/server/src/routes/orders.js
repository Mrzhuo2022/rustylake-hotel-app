/**
 * routes/orders.js —— 住客端下单 + 历史
 */

import { Router } from 'express';
import { getDb } from '../db.js';
import { createFixedWindowLimiter } from '../rateLimit.js';
import { hub } from '../sseHub.js';
import { KITCHEN_CHANNEL, guestChannel } from './sse.js';
import {
  getOrCreateSession,
  updateSessionRoom,
  genOrderId,
  normalizeRoom,
  now,
  formatOrder,
  getOrderItems,
  formatOrders,
  clientIp,
  HttpError,
} from '../util.js';

const router = Router();

/* 下单防刷：同一 IP 每分钟最多 15 单（固定窗口） */
const orderLimiter = createFixedWindowLimiter({
  max: Number(process.env.ORDER_RATE_MAX) || 15,
  windowMs: Number(process.env.ORDER_RATE_WINDOW_MS) || 60_000,
});

/* 每次请求都确保有 session（住客匿名） */
router.use((req, res, next) => {
  req.session = getOrCreateSession(req, res);
  next();
});

/**
 * POST /api/orders
 * body: { room, items: [{ id, qty, note? }] }
 */
router.post('/', (req, res) => {
  const ip = clientIp(req);
  const { allowed, retryAfter } = orderLimiter.tryHit(ip);
  if (!allowed) {
    res.set('Retry-After', String(Math.ceil(retryAfter / 1000)));
    throw new HttpError(429, `下单过于频繁，请 ${Math.ceil(retryAfter / 1000)} 秒后再试`);
  }

  const db = getDb();
  const { room, items } = req.body || {};
  const cleanRoom = normalizeRoom(room);
  if (!cleanRoom) throw new HttpError(400, '请填写送达房间号');

  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, '餐盘是空的');
  }
  if (items.length > 50) {
    throw new HttpError(400, '单次下单菜品过多（≤50 种）');
  }

  // 校验菜品 & 算总价（用 DB 价格，不信客户端）
  const stmt = db.prepare('SELECT * FROM dishes WHERE id = ? AND is_active = 1');
  const enriched = [];
  let total = 0;
  for (const it of items) {
    const qty = Math.max(1, Math.min(99, Number(it.qty) || 1));
    const dish = stmt.get(it.id);
    if (!dish) throw new HttpError(400, `菜品 ${it.id} 不存在或已下架`);
    const subtotal = dish.price * qty;
    total += subtotal;
    const note = (it.note ? String(it.note) : '').trim().slice(0, 80) || null;
    enriched.push({
      dish_id: dish.id,
      dish_name: dish.name,
      dish_price: dish.price,
      qty,
      subtotal,
      note,
    });
  }

  const id = genOrderId();
  const t = now();
  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO orders (id, session_id, room, status, total, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', ?, ?, ?)`,
    ).run(id, req.session.id, cleanRoom, total, t, t);
    const insertItem = db.prepare(
      `INSERT INTO order_items (order_id, dish_id, dish_name, dish_price, qty, subtotal, note)
       VALUES (@order_id, @dish_id, @dish_name, @dish_price, @qty, @subtotal, @note)`,
    );
    for (const e of enriched) insertItem.run({ order_id: id, ...e });
    updateSessionRoom(req.session.id, cleanRoom);
  });
  tx();

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  const formatted = formatOrder(order, getOrderItems(id));

  // 实时推送：后厨看板收到新单；住客本会话也通知
  hub.publish(KITCHEN_CHANNEL, { event: 'order:new', data: formatted });
  hub.publish(guestChannel(req.session.id), { event: 'order:status', data: formatted });

  res.status(201).json(formatted);
});

/** GET /api/orders/last —— 当前会话最近订单 */
router.get('/last', (req, res) => {
  const db = getDb();
  const order = db
    .prepare('SELECT * FROM orders WHERE session_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(req.session.id);
  if (!order) return res.json(null);
  res.json(formatOrder(order, getOrderItems(order.id)));
});

/** GET /api/orders/history —— 当前会话历史（最近 50 条） */
router.get('/history', (req, res) => {
  const db = getDb();
  const orders = db
    .prepare('SELECT * FROM orders WHERE session_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(req.session.id);
  res.json(formatOrders(orders));
});

export default router;
