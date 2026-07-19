/**
 * routes/menu.js —— 菜品 + 分类（只读，住客端用）
 */

import { Router } from 'express';
import { getDb } from '../db.js';
import { formatDish, formatCategory, HttpError } from '../util.js';

const router = Router();

/** GET /api/menu/categories —— 全部分类（含 secret 标记，前端按解锁态过滤） */
router.get('/categories', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM categories ORDER BY sort_order').all();
  res.json(rows.map(formatCategory));
});

/**
 * GET /api/menu —— 在售菜品
 * 查询参数 ?include_secret=1 才返回隐藏菜（前端默认不带，需先解锁）
 * 始终只返回 is_active = 1
 */
router.get('/', (req, res) => {
  const db = getDb();
  const includeSecret = req.query.include_secret === '1';
  const where = includeSecret
    ? 'WHERE is_active = 1'
    : 'WHERE is_active = 1 AND is_secret = 0';
  const dishes = db.prepare(`SELECT * FROM dishes ${where} ORDER BY sort_order, id`).all();
  res.json(dishes.map(formatDish));
});

/** GET /api/menu/:id —— 单个菜品（仅在售） */
router.get('/:id', (req, res) => {
  const db = getDb();
  const d = db.prepare('SELECT * FROM dishes WHERE id = ? AND is_active = 1').get(req.params.id);
  if (!d) throw new HttpError(404, '这道菜已不在菜单上');
  res.json(formatDish(d));
});

export default router;
