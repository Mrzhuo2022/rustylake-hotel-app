/**
 * admin 路由端到端测试（含 DB，真 Express + better-sqlite3）
 *
 * 用临时 DB，跑完即删。覆盖：
 *   - 未登录被拒
 *   - 登录后 tables CRUD（建/改/停用/删/查重）
 *   - settings 读写
 *
 * 运行：npm --workspace @rustylake/server test
 */

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const TMP_DB_DIR = join(__dirname, '../data-test-admin');
const TMP_DB = join(TMP_DB_DIR, 'test.sqlite');

// 用独立 DB 避免污染开发库
process.env.DB_PATH = TMP_DB;

// 动态导入（让 db.js 读到新的 DB_PATH）
const { getDb, closeDb } = await import('../src/db.js');
const { default: express } = await import('express');
const cookieParser = (await import('cookie-parser')).default;
const adminRoutes = (await import('../src/routes/admin.js')).default;
const kitchenRoutes = (await import('../src/routes/kitchen.js')).default;
const { errorHandler } = await import('../src/util.js');

let app;
let baseUrl = '';
let cookieHeader = '';

function buildApp() {
  const a = express();
  a.use(express.json());
  // 与生产一致：signed cookie 需要 secret（issueKitchenSession 使用 signed: true）
  a.use(cookieParser(process.env.COOKIE_SECRET || 'test-cookie-secret'));
  a.use('/api/kitchen', kitchenRoutes);
  a.use('/api/admin', adminRoutes);
  a.use(errorHandler);
  return a;
}

async function req(method, path, { body, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let payload = null;
  const text = await res.text();
  try { payload = JSON.parse(text); } catch { payload = text; }
  return { status: res.status, body: payload, headers: res.headers };
}

describe('admin 路由', () => {
  let server;

  before(async () => {
    // 清理 + 初始化空 DB
    try { rmSync(TMP_DB_DIR, { recursive: true, force: true }); } catch {}
    mkdirSync(TMP_DB_DIR, { recursive: true });
    getDb(); // 触发建表
    app = buildApp();
    await new Promise((resolve) => {
      server = app.listen(0, resolve);
    });
    baseUrl = `http://localhost:${server.address().port}`;
    // 登录拿 cookie（用默认口令）
    const r = await req('POST', '/api/kitchen/login', { body: { passphrase: 'rusty-lake-1932' } });
    const sc = r.body; // fetch 拿不到 set-cookie，这里用直接调
  });

  after(async () => {
    if (server) await new Promise((r) => server.close(r));
    closeDb();
    try { rmSync(TMP_DB_DIR, { recursive: true, force: true }); } catch {}
  });

  // fetch 在 Node 20+ 的 undici 暴露 set-cookie；手动用一个 cookie jar
  let cookie = '';
  async function login() {
    const res = await fetch(`${baseUrl}/api/kitchen/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passphrase: 'rusty-lake-1932' }),
    });
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    cookie = sc.find((c) => c.startsWith('rl_kitchen=')) || '';
    assert.ok(cookie, '登录应拿到 cookie');
  }

  test('未登录访问 /api/admin/tables → 401', async () => {
    const r = await req('GET', '/api/admin/tables');
    assert.equal(r.status, 401);
  });

  test('登录后建桌位 → 201', async () => {
    await login();
    const r = await req('POST', '/api/admin/tables', {
      body: { code: 'T-1', label: '测试桌', seats: 4 },
      cookie,
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.code, 'T-1');
    assert.equal(r.body.seats, 4);
    assert.equal(r.body.active, true);
  });

  test('桌位号码重复 → 409', async () => {
    const r = await req('POST', '/api/admin/tables', {
      body: { code: 'T-1' },
      cookie,
    });
    assert.equal(r.status, 409);
  });

  test('空号码 → 400', async () => {
    const r = await req('POST', '/api/admin/tables', {
      body: { code: '  ' },
      cookie,
    });
    assert.equal(r.status, 400);
  });

  test('列桌位含刚建的', async () => {
    const r = await req('GET', '/api/admin/tables', { cookie });
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.body));
    assert.ok(r.body.some((t) => t.code === 'T-1'));
  });

  test('修改桌位（改 label + seats）', async () => {
    const list = await req('GET', '/api/admin/tables', { cookie });
    const t = list.body.find((x) => x.code === 'T-1');
    const r = await req('PATCH', `/api/admin/tables/${t.id}`, {
      body: { label: '改名后', seats: 6 },
      cookie,
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.label, '改名后');
    assert.equal(r.body.seats, 6);
  });

  test('改成已存在号码 → 409', async () => {
    // 再建一个 T-2
    await req('POST', '/api/admin/tables', { body: { code: 'T-2' }, cookie });
    const list = await req('GET', '/api/admin/tables', { cookie });
    const t1 = list.body.find((x) => x.code === 'T-1');
    const r = await req('PATCH', `/api/admin/tables/${t1.id}`, {
      body: { code: 'T-2' },
      cookie,
    });
    assert.equal(r.status, 409);
  });

  test('停用桌位', async () => {
    const list = await req('GET', '/api/admin/tables', { cookie });
    const t1 = list.body.find((x) => x.code === 'T-1');
    const r = await req('PATCH', `/api/admin/tables/${t1.id}`, {
      body: { is_active: false },
      cookie,
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.active, false);
  });

  test('删桌位', async () => {
    const list = await req('GET', '/api/admin/tables', { cookie });
    const t2 = list.body.find((x) => x.code === 'T-2');
    const r = await req('DELETE', `/api/admin/tables/${t2.id}`, { cookie });
    assert.equal(r.status, 200);
    assert.equal(r.body.ok, true);
  });

  test('删不存在的桌位 → 404', async () => {
    const r = await req('DELETE', '/api/admin/tables/99999', { cookie });
    assert.equal(r.status, 404);
  });

  test('settings 读取', async () => {
    const r = await req('GET', '/api/admin/settings', { cookie });
    assert.equal(r.status, 200);
    assert.ok(typeof r.body === 'object');
  });

  test('settings 修改 guest_base_url', async () => {
    const r = await req('PATCH', '/api/admin/settings', {
      body: { guest_base_url: 'http://192.168.1.10:8787' },
      cookie,
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.guest_base_url, 'http://192.168.1.10:8787');
  });

  test('settings 非法 URL → 400', async () => {
    const r = await req('PATCH', '/api/admin/settings', {
      body: { guest_base_url: 'not-a-url' },
      cookie,
    });
    assert.equal(r.status, 400);
  });

  test('settings 空 URL → 400', async () => {
    const r = await req('PATCH', '/api/admin/settings', {
      body: { guest_base_url: '   ' },
      cookie,
    });
    assert.equal(r.status, 400);
  });

  test('settings 末尾斜杠被去掉', async () => {
    const r = await req('PATCH', '/api/admin/settings', {
      body: { guest_base_url: 'http://x.com:8787///' },
      cookie,
    });
    assert.equal(r.body.guest_base_url, 'http://x.com:8787');
  });

  test('桌位二维码返回 SVG，目标 URL 带桌位号码', async () => {
    const list = await req('GET', '/api/admin/tables', { cookie });
    const table = list.body.find((item) => item.code === 'T-1');
    const r = await req('GET', `/api/admin/tables/${table.id}/qr`, { cookie });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type') || '', /^image\/svg\+xml/);
    assert.match(String(r.body), /^<svg/);
    assert.equal(r.headers.get('x-qr-target'), 'http://x.com:8787/?room=T-1');
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });

  test('二维码下载响应带安全文件名', async () => {
    const list = await req('GET', '/api/admin/tables', { cookie });
    const table = list.body.find((item) => item.code === 'T-1');
    const r = await req('GET', `/api/admin/tables/${table.id}/qr?download=1`, { cookie });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-disposition') || '', /rustylake-table-T-1\.svg/);
  });

  test('批量 ZIP 未登录 → 401', async () => {
    const r = await req('GET', '/api/admin/tables/qr.zip');
    assert.equal(r.status, 401);
  });

  test('批量 ZIP 导出含 SVG 与 manifest', async () => {
    // 确保至少有启用桌位（T-1 可能被前面用例停用，再启一次）
    const list = await req('GET', '/api/admin/tables', { cookie });
    const t1 = list.body.find((item) => item.code === 'T-1');
    assert.ok(t1, 'T-1 应存在');
    if (!t1.active) {
      await req('PATCH', `/api/admin/tables/${t1.id}`, { cookie, body: { is_active: true } });
    }

    const res = await fetch(`${baseUrl}/api/admin/tables/qr.zip?active=1`, {
      headers: { Cookie: cookie },
    });
    const buf = Buffer.from(await res.arrayBuffer());
    assert.equal(res.status, 200, `status=${res.status} body=${buf.toString('utf8').slice(0, 200)}`);
    assert.match(res.headers.get('content-type') || '', /application\/zip/);
    assert.match(res.headers.get('content-disposition') || '', /rustylake-table-qr-.*\.zip/);
    assert.ok(Number(res.headers.get('x-qr-count')) >= 1);

    // ZIP local file header signature
    assert.equal(buf.readUInt32LE(0), 0x04034b50);
    // 至少含一个 .svg 文件名痕迹
    assert.ok(buf.includes(Buffer.from('.svg')), 'zip 应含 svg 文件名');
    assert.ok(buf.includes(Buffer.from('manifest.txt')), 'zip 应含 manifest');
  });

  test('打印页返回 HTML 卡片', async () => {
    const r = await req('GET', '/api/admin/tables/qr-print?active=1', { cookie });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type') || '', /text\/html/);
    assert.match(String(r.body), /桌位二维码/);
    assert.match(String(r.body), /window\.print/);
    assert.match(String(r.body), /T-1/);
    assert.ok(Number(r.headers.get('x-qr-count')) >= 1);
  });

  test('未登录访问菜品 → 401', async () => {
    const r = await req('GET', '/api/admin/dishes');
    assert.equal(r.status, 401);
  });

  test('分类列表可读', async () => {
    // 空库时 categories 可能为空；seed 未跑也允许 200 空数组
    const r = await req('GET', '/api/admin/categories', { cookie });
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.body));
  });

  test('无分类时新建菜品 → 400', async () => {
    const r = await req('POST', '/api/admin/dishes', {
      cookie,
      body: {
        id: 'test-dish-1',
        name: '测试菜',
        category: 'signature',
        price: 88,
        icon: 'plate',
        desc: '测试描述',
      },
    });
    // 测试库未 seed 分类时拒绝
    assert.equal(r.status, 400);
  });

  test('seed 分类后可建菜 / 改价 / 下架 / 删', async () => {
    const db = getDb();
    db.prepare(
      `INSERT OR IGNORE INTO categories (key, label, subtitle, sort_order, is_secret)
       VALUES (?, ?, ?, ?, ?)`,
    ).run('signature', '招牌', "Chef's Secrets", 1, 0);

    const created = await req('POST', '/api/admin/dishes', {
      cookie,
      body: {
        id: 'test-dish-1',
        name: '测试菜',
        category: 'signature',
        price: 88,
        icon: 'plate',
        desc: '测试描述',
        tag: '试吃',
      },
    });
    assert.equal(created.status, 201, created.body?.error || '');
    assert.equal(created.body.id, 'test-dish-1');
    assert.equal(created.body.price, 88);
    assert.equal(created.body.active, true);

    const list = await req('GET', '/api/admin/dishes', { cookie });
    assert.equal(list.status, 200);
    assert.ok(list.body.some((d) => d.id === 'test-dish-1'));

    const patched = await req('PATCH', '/api/admin/dishes/test-dish-1', {
      cookie,
      body: { price: 99, is_active: false },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.price, 99);
    assert.equal(patched.body.active, false);

    const dup = await req('POST', '/api/admin/dishes', {
      cookie,
      body: {
        id: 'test-dish-1',
        name: '重复',
        category: 'signature',
        price: 1,
        icon: 'plate',
        desc: 'x',
      },
    });
    assert.equal(dup.status, 409);

    const badIcon = await req('POST', '/api/admin/dishes', {
      cookie,
      body: {
        id: 'test-dish-2',
        name: '坏图标',
        category: 'signature',
        price: 1,
        icon: 'not-an-icon',
        desc: 'x',
      },
    });
    assert.equal(badIcon.status, 400);

    const del = await req('DELETE', '/api/admin/dishes/test-dish-1', { cookie });
    assert.equal(del.status, 200);
    assert.equal(del.body.ok, true);

    const delMiss = await req('DELETE', '/api/admin/dishes/test-dish-1', { cookie });
    assert.equal(delMiss.status, 404);
  });
});

describe('分类管理', () => {
  let server;
  let cookie = '';
  const TMP_DB_DIR2 = join(__dirname, '../data-test-categories');
  const TMP_DB2 = join(TMP_DB_DIR2, 'test.sqlite');

  function buildApp() {
    const a = express();
    a.use(express.json());
    a.use(cookieParser(process.env.COOKIE_SECRET || 'test-cookie-secret'));
    a.use('/api/kitchen', kitchenRoutes);
    a.use('/api/admin', adminRoutes);
    a.use(errorHandler);
    return a;
  }

  async function req(method, path, { body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    let payload = null;
    const text = await res.text();
    try { payload = JSON.parse(text); } catch { payload = text; }
    return { status: res.status, body: payload, headers: res.headers };
  }

  before(async () => {
    try { rmSync(TMP_DB_DIR2, { recursive: true, force: true }); } catch {}
    mkdirSync(TMP_DB_DIR2, { recursive: true });
    // 复用同一 getDb（已建表），但用一个独立会话。用临时 DB 会污染 admin.test 的 db 单例，
    // 这里改为在原有 DB 上测，保证 categories 增删不影响 admin.test（其默认无分类）。
    process.env.DB_PATH = TMP_DB2;
    // 触发重建：先关再开
    try { closeDb(); } catch {}
    const { getDb: getDb2 } = await import('../src/db.js');
    getDb2(); // 建表
    app = buildApp();
    await new Promise((resolve) => { server = app.listen(0, resolve); });
    baseUrl = `http://localhost:${server.address().port}`;

    const res = await fetch(`${baseUrl}/api/kitchen/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passphrase: 'rusty-lake-1932' }),
    });
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    cookie = sc.find((c) => c.startsWith('rl_kitchen=')) || '';
    assert.ok(cookie, '分类测试需先登录');

    const db = getDb();
    db.prepare(
      `INSERT OR IGNORE INTO categories (key, label, subtitle, sort_order, is_secret) VALUES (?, ?, ?, ?, ?)`,
    ).run('starter', '前菜', 'Overture', 2, 0);
    db.prepare(
      `INSERT OR IGNORE INTO categories (key, label, subtitle, sort_order, is_secret) VALUES (?, ?, ?, ?, ?)`,
    ).run('main', '主菜', 'Main Course', 3, 0);
  });

  after(async () => {
    if (server) await new Promise((r) => server.close(r));
    closeDb();
    try { rmSync(TMP_DB_DIR2, { recursive: true, force: true }); } catch {}
  });

  test('未登录访问分类 → 401', async () => {
    const saved = cookie;
    cookie = '';
    const r = await req('GET', '/api/admin/categories');
    cookie = saved;
    assert.equal(r.status, 401);
  });

  test('分类列表含菜品数', async () => {
    const r = await req('GET', '/api/admin/categories');
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.body));
    for (const c of r.body) {
      assert.equal(typeof c.dishCount, 'number');
    }
  });

  test('新建分类 → 201，重复 key → 409', async () => {
    const r = await req('POST', '/api/admin/categories', {
      body: { key: 'seasonal', label: '季节限定', subtitle: 'Seasonal', is_secret: false },
    });
    assert.equal(r.status, 201, r.body?.error || '');
    assert.equal(r.body.key, 'seasonal');
    assert.equal(r.body.label, '季节限定');

    const dup = await req('POST', '/api/admin/categories', {
      body: { key: 'seasonal', label: '重复' },
    });
    assert.equal(dup.status, 409);
  });

  test('修改分类 label / 排序', async () => {
    const r = await req('PATCH', '/api/admin/categories/seasonal', {
      body: { label: '时令菜单', sort_order: 5 },
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.label, '时令菜单');
    assert.equal(r.body.sortOrder, 5);
  });

  test('改 key 会迁移菜品', async () => {
    const db = getDb();
    db.prepare('INSERT OR IGNORE INTO dishes (id, name, category, price, tag, icon, descp, is_secret, sort_order, is_active) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run('cat-test-1', '测试菜', 'seasonal', 50, null, 'plate', 'x', 0, 1, 1);
    const r = await req('PATCH', '/api/admin/categories/seasonal', {
      body: { key: 'seasonal2' },
    });
    assert.equal(r.status, 200, r.body?.error || '');
    assert.equal(r.body.key, 'seasonal2');
    const moved = db.prepare('SELECT category FROM dishes WHERE id = ?').get('cat-test-1');
    assert.equal(moved.category, 'seasonal2');
    db.prepare('DELETE FROM dishes WHERE id = ?').run('cat-test-1');
  });

  test('删除非空分类 → 409', async () => {
    const db = getDb();
    db.prepare('INSERT OR IGNORE INTO dishes (id, name, category, price, tag, icon, descp, is_secret, sort_order, is_active) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run('cat-test-2', '测试菜2', 'seasonal2', 50, null, 'plate', 'x', 0, 1, 1);
    const r = await req('DELETE', '/api/admin/categories/seasonal2');
    assert.equal(r.status, 409);
    db.prepare('DELETE FROM dishes WHERE id = ?').run('cat-test-2');
  });

  test('删除空分类 → 200，再删 → 404', async () => {
    const r = await req('DELETE', '/api/admin/categories/seasonal2');
    assert.equal(r.status, 200);
    assert.equal(r.body.ok, true);
    const miss = await req('DELETE', '/api/admin/categories/seasonal2');
    assert.equal(miss.status, 404);
  });

  test('reorder 按数组重写 sort_order', async () => {
    // 当前有 starter, main；用 main, starter 排序
    const r = await req('POST', '/api/admin/categories/reorder', {
      body: { keys: ['main', 'starter'] },
    });
    assert.equal(r.status, 200);
    const order = r.body.map((c) => c.key);
    assert.deepEqual(order.slice(0, 2), ['main', 'starter']);
    assert.equal(r.body[0].sortOrder, 0);
    assert.equal(r.body[1].sortOrder, 1);
  });

  test('reorder 未知 key → 400', async () => {
    const r = await req('POST', '/api/admin/categories/reorder', {
      body: { keys: ['nope'] },
    });
    assert.equal(r.status, 400);
  });

  test('reorder 非数组 → 400', async () => {
    const r = await req('POST', '/api/admin/categories/reorder', {
      body: { keys: 'not-array' },
    });
    assert.equal(r.status, 400);
  });
});
