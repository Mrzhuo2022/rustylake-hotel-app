/**
 * routes/admin.js —— 后台端：桌位管理 + 菜品管理 + 设置
 *
 * 鉴权：复用后厨口令 cookie（isKitchenAuthed），即"员工控制台"共用一套登录。
 *   后台端前端调用 /api/kitchen/login 即可拿到 cookie。
 *
 * 路由：
 *   GET    /api/admin/tables            列表
 *   POST   /api/admin/tables            新建 { code, label?, seats? }
 *   PATCH  /api/admin/tables/:id        修改 { code?, label?, seats?, is_active? }
 *   DELETE /api/admin/tables/:id        删除
 *   GET    /api/admin/tables/:id/qr     生成二维码 SVG
 *   GET    /api/admin/tables/qr.zip     批量导出 ZIP（?active=1 仅启用）
 *   GET    /api/admin/tables/qr-print   批量打印页 HTML
 *   GET    /api/admin/categories        分类列表（含菜品数）
 *   POST   /api/admin/categories        新建分类
 *   PATCH  /api/admin/categories/:key   修改分类
 *   DELETE /api/admin/categories/:key   删除分类（有菜品则 409）
 *   POST   /api/admin/categories/reorder  重排 { keys: string[] }
 *   GET    /api/admin/dishes            菜品列表（含下架/隐藏）
 *   POST   /api/admin/dishes            新建菜品
 *   PATCH  /api/admin/dishes/:id        修改菜品
 *   DELETE /api/admin/dishes/:id        删除菜品
 *   GET    /api/admin/settings          全部设置
 *   PATCH  /api/admin/settings          修改设置 { guest_base_url? }
 */

import { Router } from 'express';
import QRCode from 'qrcode';
import { getDb } from '../db.js';
import { buildZip } from '../zipStore.js';
import {
  isKitchenAuthed,
  formatTable,
  formatDish,
  formatCategory,
  HttpError,
  now,
} from '../util.js';
import { ICON_KEYS, isValidIcon } from '../../../shared/src/icons.js';

const router = Router();

/** 与 shared/icons.js 的 ICONS 键保持一致（手绘 SVG 插画） */
const ALLOWED_ICONS = new Set(ICON_KEYS);

/** 全部 admin 路由需登录（复用后厨 cookie） */
router.use((req, _res, next) => {
  if (!isKitchenAuthed(req)) throw new HttpError(401, '请先登录员工控制台');
  next();
});

function normalizeDishId(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function parseDishBody(body, { partial = false } = {}) {
  const src = body || {};
  const out = {};

  if (!partial || src.name !== undefined) {
    const name = String(src.name || '').trim().slice(0, 80);
    if (!name) throw new HttpError(400, '请填写菜品名称');
    out.name = name;
  }
  if (!partial || src.category !== undefined) {
    const category = String(src.category || '').trim();
    if (!category) throw new HttpError(400, '请选择分类');
    out.category = category;
  }
  if (!partial || src.price !== undefined) {
    const price = Number(src.price);
    if (!Number.isFinite(price) || price < 0 || price > 999999) {
      throw new HttpError(400, '价格需为 0～999999 的数字');
    }
    out.price = Math.round(price);
  }
  if (!partial || src.tag !== undefined) {
    const tag = String(src.tag ?? '').trim().slice(0, 32);
    out.tag = tag || null;
  }
  if (!partial || src.icon !== undefined) {
    const icon = String(src.icon || 'plate').trim();
    if (!isValidIcon(icon) && !ALLOWED_ICONS.has(icon)) {
      throw new HttpError(400, `未知图标：${icon}`);
    }
    out.icon = icon;
  }
  if (!partial || src.desc !== undefined || src.descp !== undefined) {
    const descp = String(src.desc ?? src.descp ?? '').trim().slice(0, 600);
    if (!descp) throw new HttpError(400, '请填写菜品描述');
    out.descp = descp;
  }
  if (!partial || src.story !== undefined) {
    const story = String(src.story ?? '').trim().slice(0, 600);
    out.story = story || null;
  }
  if (!partial || src.is_secret !== undefined || src.secret !== undefined) {
    const secret = src.is_secret !== undefined ? src.is_secret : src.secret;
    out.is_secret = secret ? 1 : 0;
  }
  if (!partial || src.is_active !== undefined || src.active !== undefined) {
    const active = src.is_active !== undefined ? src.is_active : src.active;
    // partial 且未传 active 时不强制；新建默认在售
    if (active !== undefined) out.is_active = active ? 1 : 0;
  }
  if (!partial || src.sort_order !== undefined || src.sortOrder !== undefined) {
    const so = Number(src.sort_order ?? src.sortOrder ?? 0);
    out.sort_order = Number.isFinite(so) ? Math.max(0, Math.min(9999, Math.round(so))) : 0;
  }

  return out;
}

/* ---------- 桌位 CRUD ---------- */

function getGuestBaseUrl(db) {
  const setting = db.prepare("SELECT value FROM settings WHERE key = 'guest_base_url'").get();
  const baseUrl = String(setting?.value || '').trim().replace(/\/+$/, '');
  if (!baseUrl) throw new HttpError(409, '请先在后台设置住客点餐地址');
  return baseUrl;
}

function tableTargetUrl(baseUrl, code) {
  return `${baseUrl}/?room=${encodeURIComponent(code)}`;
}

function safeTableCode(code) {
  return String(code).replace(/[^a-zA-Z0-9_-]/g, '_') || 'table';
}

async function makeQrSvg(targetUrl, width = 512) {
  return QRCode.toString(targetUrl, {
    type: 'svg',
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#2a2418', light: '#ede2c8' },
  });
}

function listTablesForExport(db, query) {
  // active=1 仅启用；active=0 仅停用；缺省全部
  if (query.active === '1') {
    return db.prepare('SELECT * FROM tables WHERE is_active = 1 ORDER BY id ASC').all();
  }
  if (query.active === '0') {
    return db.prepare('SELECT * FROM tables WHERE is_active = 0 ORDER BY id ASC').all();
  }
  return db.prepare('SELECT * FROM tables ORDER BY id ASC').all();
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
}

/** GET /api/admin/tables */
router.get('/tables', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM tables ORDER BY id ASC').all();
  res.json(rows.map(formatTable));
});

/**
 * GET /api/admin/tables/qr.zip
 * 批量导出桌位二维码 SVG 的 ZIP（须写在 /:id 路由之前）
 * ?active=1 仅启用桌位（推荐打印贴桌时用）
 */
router.get('/tables/qr.zip', async (req, res, next) => {
  try {
    const db = getDb();
    const baseUrl = getGuestBaseUrl(db);
    const tables = listTablesForExport(db, req.query);
    if (tables.length === 0) throw new HttpError(404, '没有可导出的桌位');

    const files = [];
    const usedNames = new Set();
    for (const table of tables) {
      const targetUrl = tableTargetUrl(baseUrl, table.code);
      const svg = await makeQrSvg(targetUrl);
      let base = `rustylake-table-${safeTableCode(table.code)}`;
      let name = `${base}.svg`;
      let n = 2;
      while (usedNames.has(name)) {
        name = `${base}-${n}.svg`;
        n += 1;
      }
      usedNames.add(name);
      files.push({ name, data: svg });
    }

    // 附带一份清单，方便对照
    const manifest = tables
      .map((t) => `${t.code}\t${tableTargetUrl(baseUrl, t.code)}\t${t.label || ''}`)
      .join('\n');
    files.push({
      name: 'manifest.txt',
      data: `锈湖旅馆 · 桌位二维码清单\nbase: ${baseUrl}\ncount: ${tables.length}\n\ncode\turl\tlabel\n${manifest}\n`,
    });

    const zip = buildZip(files);
    const stamp = new Date().toISOString().slice(0, 10);
    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="rustylake-table-qr-${stamp}.zip"`,
      'Cache-Control': 'no-store',
      'X-QR-Count': String(tables.length),
    });
    res.send(zip);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/admin/tables/qr-print
 * 浏览器可打印的 HTML 页（每桌一张卡片：大号桌号 + 二维码 + 链接）
 */
router.get('/tables/qr-print', async (req, res, next) => {
  try {
    const db = getDb();
    const baseUrl = getGuestBaseUrl(db);
    const tables = listTablesForExport(db, req.query);
    if (tables.length === 0) throw new HttpError(404, '没有可打印的桌位');

    const cards = [];
    for (const table of tables) {
      const targetUrl = tableTargetUrl(baseUrl, table.code);
      const svg = await makeQrSvg(targetUrl, 280);
      cards.push({ table, targetUrl, svg });
    }

    const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>锈湖旅馆 · 桌位二维码打印</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      font-family: "Noto Serif SC", "Songti SC", serif;
      background: #f4ebda;
      color: #2a2418;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 18px;
      padding: 12px 14px;
      border: 2px solid #2a2418;
      background: #ede2c8;
    }
    .toolbar h1 { margin: 0; font-size: 1.15rem; letter-spacing: 0.08em; }
    .toolbar p { margin: 4px 0 0; font-size: 0.85rem; opacity: 0.8; }
    .toolbar button {
      min-height: 40px;
      padding: 0 16px;
      border: 2px solid #2a2418;
      background: #2a2418;
      color: #ede2c8;
      font: inherit;
      cursor: pointer;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
      gap: 16px;
    }
    .card {
      break-inside: avoid;
      page-break-inside: avoid;
      padding: 16px 14px 18px;
      border: 2px solid #2a2418;
      background: #ede2c8;
      text-align: center;
    }
    .card .code {
      font-size: 1.8rem;
      font-weight: 700;
      letter-spacing: 0.12em;
      margin-bottom: 4px;
    }
    .card .label {
      min-height: 1.2em;
      margin-bottom: 10px;
      font-size: 0.88rem;
      opacity: 0.75;
    }
    .card .qr {
      display: flex;
      justify-content: center;
      margin: 0 auto 10px;
    }
    .card .qr svg { width: 180px; height: 180px; max-width: 100%; }
    .card .url {
      word-break: break-all;
      font-size: 0.68rem;
      line-height: 1.35;
      opacity: 0.7;
      font-family: ui-monospace, monospace;
    }
    .card .hint {
      margin-top: 8px;
      font-size: 0.78rem;
      letter-spacing: 0.06em;
    }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
      .grid { gap: 10mm; padding: 8mm; }
      .card { border-width: 1.5pt; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <h1>锈湖旅馆 · 桌位二维码</h1>
      <p>共 ${cards.length} 桌 · 入口 ${escapeHtml(baseUrl)} · 打印后可裁切贴桌</p>
    </div>
    <button type="button" onclick="window.print()">打印本页</button>
  </div>
  <div class="grid">
    ${cards
      .map(
        ({ table, targetUrl, svg }) => `
    <article class="card">
      <div class="code">${escapeHtml(table.code)}</div>
      <div class="label">${escapeHtml(table.label || '扫码点餐')}</div>
      <div class="qr">${svg}</div>
      <div class="url">${escapeHtml(targetUrl)}</div>
      <div class="hint">请用手机扫码点餐</div>
    </article>`,
      )
      .join('')}
  </div>
  <script>
    // 可选：?autoprint=1 打开后自动调起打印
    if (new URLSearchParams(location.search).get('autoprint') === '1') {
      window.addEventListener('load', () => setTimeout(() => window.print(), 300));
    }
  </script>
</body>
</html>`;

    res.type('html');
    res.set('Cache-Control', 'no-store');
    res.set('X-QR-Count', String(cards.length));
    res.send(html);
  } catch (error) {
    next(error);
  }
});

/** GET /api/admin/tables/:id/qr —— 生成该桌位的点餐二维码 SVG */
router.get('/tables/:id/qr', async (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    const table = db.prepare('SELECT * FROM tables WHERE id = ?').get(id);
    if (!table) throw new HttpError(404, '桌位不存在');

    const baseUrl = getGuestBaseUrl(db);
    const targetUrl = tableTargetUrl(baseUrl, table.code);
    const svg = await makeQrSvg(targetUrl);

    const safeCode = safeTableCode(table.code);
    res.type('image/svg+xml');
    res.set('Cache-Control', 'no-store');
    res.set('X-QR-Target', targetUrl);
    if (req.query.download === '1') {
      res.attachment(`rustylake-table-${safeCode}.svg`);
    }
    res.send(svg);
  } catch (error) {
    next(error);
  }
});

/** POST /api/admin/tables  body: { code, label?, seats? } */
router.post('/tables', (req, res) => {
  const db = getDb();
  const code = String(req.body?.code || '').trim();
  if (!code) throw new HttpError(400, '请填写桌位号码');
  if (code.length > 32) throw new HttpError(400, '桌位号码过长（≤32 字符）');

  const label = String(req.body?.label || '').trim().slice(0, 60) || null;
  const seats = Math.max(1, Math.min(99, Number(req.body?.seats) || 2));

  const dup = db.prepare('SELECT id FROM tables WHERE code = ?').get(code);
  if (dup) throw new HttpError(409, `桌位号码 ${code} 已存在`);

  const t = now();
  const info = db
    .prepare(
      `INSERT INTO tables (code, label, seats, is_active, created_at, updated_at)
       VALUES (?, ?, ?, 1, ?, ?)`,
    )
    .run(code, label, seats, t, t);
  const row = db.prepare('SELECT * FROM tables WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(formatTable(row));
});

/** PATCH /api/admin/tables/:id  body: { code?, label?, seats?, is_active? } */
router.patch('/tables/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM tables WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, '桌位不存在');

  const patch = {};
  if (req.body?.code !== undefined) {
    const code = String(req.body.code).trim();
    if (!code) throw new HttpError(400, '桌位号码不能为空');
    if (code.length > 32) throw new HttpError(400, '桌位号码过长');
    const dup = db.prepare('SELECT id FROM tables WHERE code = ? AND id != ?').get(code, id);
    if (dup) throw new HttpError(409, `桌位号码 ${code} 已存在`);
    patch.code = code;
  }
  if (req.body?.label !== undefined) {
    const label = String(req.body.label).trim().slice(0, 60);
    patch.label = label || null;
  }
  if (req.body?.seats !== undefined) {
    patch.seats = Math.max(1, Math.min(99, Number(req.body.seats) || 2));
  }
  if (req.body?.is_active !== undefined) {
    patch.is_active = req.body.is_active ? 1 : 0;
  }

  const sets = Object.keys(patch)
    .map((k) => `${k} = @${k}`)
    .join(', ');
  if (!sets) throw new HttpError(400, '没有要修改的字段');

  db.prepare(`UPDATE tables SET ${sets}, updated_at = @t WHERE id = @id`).run({
    ...patch,
    t: now(),
    id,
  });
  const row = db.prepare('SELECT * FROM tables WHERE id = ?').get(id);
  res.json(formatTable(row));
});

/** DELETE /api/admin/tables/:id */
router.delete('/tables/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM tables WHERE id = ?').run(id);
  if (info.changes === 0) throw new HttpError(404, '桌位不存在');
  res.json({ ok: true });
});

/* ---------- 分类管理 ---------- */

function normalizeCategoryKey(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

function parseCategoryBody(body, { partial = false } = {}) {
  const src = body || {};
  const out = {};

  if (!partial || src.label !== undefined) {
    const label = String(src.label || '').trim().slice(0, 40);
    if (!label) throw new HttpError(400, '请填写分类名称');
    out.label = label;
  }
  if (!partial || src.subtitle !== undefined) {
    const subtitle = String(src.subtitle ?? '').trim().slice(0, 60);
    out.subtitle = subtitle || null;
  }
  if (!partial || src.sort_order !== undefined || src.sortOrder !== undefined) {
    const so = Number(src.sort_order ?? src.sortOrder ?? 0);
    out.sort_order = Number.isFinite(so) ? Math.max(0, Math.min(9999, Math.round(so))) : 0;
  }
  if (!partial || src.is_secret !== undefined || src.secret !== undefined) {
    const secret = src.is_secret !== undefined ? src.is_secret : src.secret;
    if (secret !== undefined) out.is_secret = secret ? 1 : 0;
  }
  return out;
}

function getCategoriesWithCount(db) {
  return db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM dishes d WHERE d.category = c.key) AS dish_count
       FROM categories c
       ORDER BY c.sort_order, c.key`,
    )
    .all();
}

/** GET /api/admin/categories —— 分类（含 secret + 菜品数） */
router.get('/categories', (_req, res) => {
  const db = getDb();
  res.json(getCategoriesWithCount(db).map(formatCategory));
});

/**
 * POST /api/admin/categories/reorder  body: { keys: string[] }
 * 按数组顺序重写 sort_order（0,1,2…）；须写在 /:key 之前
 */
router.post('/categories/reorder', (req, res) => {
  const db = getDb();
  const keys = req.body?.keys;
  if (!Array.isArray(keys) || keys.length === 0) {
    throw new HttpError(400, '请提供 keys 数组');
  }
  const existing = db.prepare('SELECT key FROM categories').all().map((r) => r.key);
  const existingSet = new Set(existing);
  const seen = new Set();
  for (const k of keys) {
    const key = String(k);
    if (!existingSet.has(key)) throw new HttpError(400, `未知分类：${key}`);
    if (seen.has(key)) throw new HttpError(400, `重复的 key：${key}`);
    seen.add(key);
  }
  // 未出现在 keys 里的分类排在末尾保持相对顺序
  const rest = existing.filter((k) => !seen.has(k));
  const ordered = [...keys.map(String), ...rest];

  const update = db.prepare('UPDATE categories SET sort_order = ? WHERE key = ?');
  const tx = db.transaction(() => {
    ordered.forEach((key, i) => update.run(i, key));
  });
  tx();
  res.json(getCategoriesWithCount(db).map(formatCategory));
});

/** POST /api/admin/categories */
router.post('/categories', (req, res) => {
  const db = getDb();
  let key = normalizeCategoryKey(req.body?.key);
  if (!key) key = normalizeCategoryKey(req.body?.label);
  if (!key) throw new HttpError(400, '请填写分类 key 或名称');
  if (db.prepare('SELECT key FROM categories WHERE key = ?').get(key)) {
    throw new HttpError(409, `分类 ${key} 已存在`);
  }

  const fields = parseCategoryBody(req.body, { partial: false });
  if (fields.is_secret === undefined) fields.is_secret = 0;
  if (fields.sort_order === undefined) {
    const max = db.prepare('SELECT COALESCE(MAX(sort_order), -1) AS m FROM categories').get().m;
    fields.sort_order = max + 1;
  }

  db.prepare(
    `INSERT INTO categories (key, label, subtitle, sort_order, is_secret)
     VALUES (@key, @label, @subtitle, @sort_order, @is_secret)`,
  ).run({ key, ...fields });

  const row = db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM dishes d WHERE d.category = c.key) AS dish_count
       FROM categories c WHERE c.key = ?`,
    )
    .get(key);
  res.status(201).json(formatCategory(row));
});

/** PATCH /api/admin/categories/:key */
router.patch('/categories/:key', (req, res) => {
  const db = getDb();
  const oldKey = String(req.params.key || '');
  const existing = db.prepare('SELECT * FROM categories WHERE key = ?').get(oldKey);
  if (!existing) throw new HttpError(404, '分类不存在');

  const fields = parseCategoryBody(req.body, { partial: true });
  let newKey = oldKey;
  if (req.body?.key !== undefined) {
    newKey = normalizeCategoryKey(req.body.key);
    if (!newKey) throw new HttpError(400, '分类 key 不能为空');
    if (newKey !== oldKey) {
      const dup = db.prepare('SELECT key FROM categories WHERE key = ?').get(newKey);
      if (dup) throw new HttpError(409, `分类 ${newKey} 已存在`);
    }
  }

  if (Object.keys(fields).length === 0 && newKey === oldKey) {
    throw new HttpError(400, '没有要修改的字段');
  }

  const tx = db.transaction(() => {
    if (newKey !== oldKey) {
      // 先插入新 key，迁移菜品，再删旧 key（避免 FK 失败）
      db.prepare(
        `INSERT INTO categories (key, label, subtitle, sort_order, is_secret)
         VALUES (?, ?, ?, ?, ?)`,
      ).run(
        newKey,
        fields.label ?? existing.label,
        fields.subtitle !== undefined ? fields.subtitle : existing.subtitle,
        fields.sort_order ?? existing.sort_order,
        fields.is_secret !== undefined ? fields.is_secret : existing.is_secret,
      );
      db.prepare('UPDATE dishes SET category = ? WHERE category = ?').run(newKey, oldKey);
      db.prepare('DELETE FROM categories WHERE key = ?').run(oldKey);
    } else {
      const sets = Object.keys(fields)
        .map((k) => `${k} = @${k}`)
        .join(', ');
      if (sets) {
        db.prepare(`UPDATE categories SET ${sets} WHERE key = @key`).run({ ...fields, key: oldKey });
      }
    }
  });
  tx();

  const row = db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM dishes d WHERE d.category = c.key) AS dish_count
       FROM categories c WHERE c.key = ?`,
    )
    .get(newKey);
  res.json(formatCategory(row));
});

/** DELETE /api/admin/categories/:key —— 有菜品时拒绝 */
router.delete('/categories/:key', (req, res) => {
  const db = getDb();
  const key = String(req.params.key || '');
  const existing = db.prepare('SELECT key FROM categories WHERE key = ?').get(key);
  if (!existing) throw new HttpError(404, '分类不存在');

  const n = db.prepare('SELECT COUNT(*) AS n FROM dishes WHERE category = ?').get(key).n;
  if (n > 0) {
    throw new HttpError(409, `分类下仍有 ${n} 道菜，请先迁移或删除菜品`);
  }

  db.prepare('DELETE FROM categories WHERE key = ?').run(key);
  res.json({ ok: true });
});

/* ---------- 菜品管理 ---------- */

/**
 * GET /api/admin/dishes
 * ?category=&active=1|0&secret=1|0&q=
 */
router.get('/dishes', (req, res) => {
  const db = getDb();
  const where = [];
  const params = {};
  if (req.query.category) {
    where.push('category = @category');
    params.category = String(req.query.category);
  }
  if (req.query.active === '1' || req.query.active === '0') {
    where.push('is_active = @active');
    params.active = Number(req.query.active);
  }
  if (req.query.secret === '1' || req.query.secret === '0') {
    where.push('is_secret = @secret');
    params.secret = Number(req.query.secret);
  }
  if (req.query.q) {
    where.push('(name LIKE @q OR id LIKE @q OR descp LIKE @q)');
    params.q = `%${String(req.query.q).trim().slice(0, 40)}%`;
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT * FROM dishes ${whereSql}
       ORDER BY category, sort_order, id`,
    )
    .all(params);
  res.json(rows.map(formatDish));
});

/** POST /api/admin/dishes */
router.post('/dishes', (req, res) => {
  const db = getDb();
  let id = normalizeDishId(req.body?.id);
  if (!id) {
    // 未给 id 时由名称生成
    id = normalizeDishId(req.body?.name);
  }
  if (!id) throw new HttpError(400, '请填写菜品 ID 或名称');
  if (db.prepare('SELECT id FROM dishes WHERE id = ?').get(id)) {
    throw new HttpError(409, `菜品 ID ${id} 已存在`);
  }

  const fields = parseDishBody(req.body, { partial: false });
  // 新建默认在售
  if (fields.is_active === undefined) fields.is_active = 1;
  if (fields.is_secret === undefined) fields.is_secret = 0;
  if (fields.sort_order === undefined) fields.sort_order = 0;
  if (fields.icon === undefined) fields.icon = 'plate';

  const cat = db.prepare('SELECT key FROM categories WHERE key = ?').get(fields.category);
  if (!cat) throw new HttpError(400, `分类不存在：${fields.category}`);

  db.prepare(
    `INSERT INTO dishes
       (id, name, category, price, tag, icon, descp, story, is_secret, sort_order, is_active)
     VALUES
       (@id, @name, @category, @price, @tag, @icon, @descp, @story, @is_secret, @sort_order, @is_active)`,
  ).run({ id, ...fields });

  const row = db.prepare('SELECT * FROM dishes WHERE id = ?').get(id);
  res.status(201).json(formatDish(row));
});

/** PATCH /api/admin/dishes/:id */
router.patch('/dishes/:id', (req, res) => {
  const db = getDb();
  const id = String(req.params.id || '');
  const existing = db.prepare('SELECT * FROM dishes WHERE id = ?').get(id);
  if (!existing) throw new HttpError(404, '菜品不存在');

  const fields = parseDishBody(req.body, { partial: true });
  if (Object.keys(fields).length === 0) throw new HttpError(400, '没有要修改的字段');

  if (fields.category) {
    const cat = db.prepare('SELECT key FROM categories WHERE key = ?').get(fields.category);
    if (!cat) throw new HttpError(400, `分类不存在：${fields.category}`);
  }

  // 允许改 id？一般不允许，保持稳定引用
  const sets = Object.keys(fields)
    .map((k) => `${k} = @${k}`)
    .join(', ');
  db.prepare(`UPDATE dishes SET ${sets} WHERE id = @id`).run({ ...fields, id });

  const row = db.prepare('SELECT * FROM dishes WHERE id = ?').get(id);
  res.json(formatDish(row));
});

/** DELETE /api/admin/dishes/:id —— 硬删除（历史订单仍有快照） */
router.delete('/dishes/:id', (req, res) => {
  const db = getDb();
  const id = String(req.params.id || '');
  const info = db.prepare('DELETE FROM dishes WHERE id = ?').run(id);
  if (info.changes === 0) throw new HttpError(404, '菜品不存在');
  res.json({ ok: true });
});

/* ---------- 设置 ---------- */

/** GET /api/admin/settings */
router.get('/settings', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const obj = {};
  for (const r of rows) obj[r.key] = r.value;
  res.json(obj);
});

/** PATCH /api/admin/settings  body: { guest_base_url?, ... } */
router.patch('/settings', (req, res) => {
  const db = getDb();
  const body = req.body || {};
  const allowed = ['guest_base_url'];
  const t = now();
  const upsert = db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (@key, @value, @t)
     ON CONFLICT(key) DO UPDATE SET value = @value, updated_at = @t`,
  );
  const tx = db.transaction(() => {
    for (const key of allowed) {
      if (body[key] !== undefined) {
        let value = String(body[key]).trim();
        if (key === 'guest_base_url') {
          if (!value) throw new HttpError(400, '对外访问地址不能为空');
          // 去掉末尾斜杠，保证拼 URL 时不重复
          value = value.replace(/\/+$/, '');
          if (!/^https?:\/\//.test(value)) throw new HttpError(400, '地址需以 http:// 或 https:// 开头');
        }
        upsert.run({ key, value, t });
      }
    }
  });
  tx();
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const obj = {};
  for (const r of rows) obj[r.key] = r.value;
  res.json(obj);
});

export default router;
