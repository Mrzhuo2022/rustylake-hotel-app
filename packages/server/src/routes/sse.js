/**
 * routes/sse.js —— SSE 订阅端点
 *
 *   GET /api/stream/kitchen   后厨看板推送（需登录）
 *     事件：order:new / order:update / tickets:refresh
 *   GET /api/stream/orders    住客当前会话推送（基于 cookie session）
 *     事件：order:status
 *
 * SSE 单向推送，鉴权复用 cookie（同源部署天然携带）。
 * 路径放 /api/stream/* 避免被 kitchen/orders 路由的兜底拦截。
 */

import { Router } from 'express';
import { hub, initSseStream } from '../sseHub.js';
import { getOrCreateSession, isKitchenAuthed, HttpError } from '../util.js';

const router = Router();

const KITCHEN_CHANNEL = 'kitchen';
const guestChannel = (sessionId) => `guest:${sessionId}`;

/** GET /kitchen —— 后厨看板订阅（挂载在 /api/stream） */
router.get('/kitchen', (req, res, next) => {
  try {
    if (!isKitchenAuthed(req)) throw new HttpError(401, '请先登录后厨');
    initSseStream(res);
    hub.subscribe(KITCHEN_CHANNEL, res);
  } catch (e) {
    next(e);
  }
});

/** GET /orders —— 住客订阅本会话订单状态（挂载在 /api/stream） */
router.get('/orders', (req, res, next) => {
  try {
    const session = getOrCreateSession(req, res);
    initSseStream(res);
    hub.subscribe(guestChannel(session.id), res);
  } catch (e) {
    next(e);
  }
});

export default router;
export { KITCHEN_CHANNEL, guestChannel };
