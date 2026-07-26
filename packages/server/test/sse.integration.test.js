/**
 * SSE 集成测试：真 Express + better-sqlite3
 *
 * 覆盖：
 *   - 未登录订阅 /api/stream/kitchen → 401
 *   - 登录后订阅 → 收到 SSE 头 + connected 帧
 *   - POST /api/orders → 触发 order:new 推送到 kitchen 流
 *   - PATCH /api/kitchen/tickets/:id/status → 触发 order:update
 *   - 住客 /api/stream/orders 收到本会话 order:status
 */

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const TMP_DB_DIR = join(__dirname, '../data-test-sse');
const TMP_DB = join(TMP_DB_DIR, 'test.sqlite');
process.env.DB_PATH = TMP_DB;

const { getDb, closeDb } = await import('../src/db.js');
const { default: express } = await import('express');
const cookieParser = (await import('cookie-parser')).default;
const menuRoutes = (await import('../src/routes/menu.js')).default;
const ordersRoutes = (await import('../src/routes/orders.js')).default;
const kitchenRoutes = (await import('../src/routes/kitchen.js')).default;
const sseRoutes = (await import('../src/routes/sse.js')).default;
const { errorHandler } = await import('../src/util.js');

let app;
let server;
let baseUrl = '';
let cookie = '';

function buildApp() {
  const a = express();
  a.use(express.json({ limit: '32kb' }));
  a.use(cookieParser(process.env.COOKIE_SECRET || 'test-cookie-secret'));
  a.use('/api/menu', menuRoutes);
  a.use('/api/stream', sseRoutes);
  a.use('/api/orders', ordersRoutes);
  a.use('/api/kitchen', kitchenRoutes);
  a.use(errorHandler);
  return a;
}

async function login() {
  const res = await fetch(`${baseUrl}/api/kitchen/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passphrase: 'rusty-lake-1932' }),
  });
  const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  cookie = sc.find((c) => c.startsWith('rl_kitchen=')) || '';
  assert.ok(cookie, '需登录拿到 cookie');
}

async function req(method, path, { body, cookie: ck, headers = {} } = {}) {
  const h = { 'Content-Type': 'application/json', ...headers };
  if (ck) h.Cookie = ck;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: h,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let payload = null;
  try { payload = JSON.parse(text); } catch { payload = text; }
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return { status: res.status, body: payload, headers: res.headers, setCookie };
}

describe('SSE 实时推送', () => {
  before(async () => {
    try { rmSync(TMP_DB_DIR, { recursive: true, force: true }); } catch {}
    mkdirSync(TMP_DB_DIR, { recursive: true });
    getDb();
    // 准备一个分类 + 一道在售菜，便于下单
    const db = getDb();
    db.prepare(`INSERT OR IGNORE INTO categories (key,label,subtitle,sort_order,is_secret) VALUES (?,?,?,?,?)`)
      .run('signature', '招牌', 'Chef', 1, 0);
    db.prepare(`INSERT OR IGNORE INTO dishes (id,name,category,price,tag,icon,descp,is_secret,sort_order,is_active) VALUES (?,?,?,?,?,?,?,?,?,?)`)
      .run('sse-test-dish', '测试菜', 'signature', 100, null, 'plate', 'x', 0, 1, 1);

    app = buildApp();
    // listen(0) 取随机可用端口，避免固定端口冲突/落入系统保留端口段
    await new Promise((resolve) => { server = app.listen(0, resolve); });
    baseUrl = `http://localhost:${server.address().port}`;
    await login();
  });

  after(async () => {
    if (server) await new Promise((r) => server.close(r));
    closeDb();
    try { rmSync(TMP_DB_DIR, { recursive: true, force: true }); } catch {}
  });

  test('未登录订阅 kitchen → 401', async () => {
    const res = await fetch(`${baseUrl}/api/stream/kitchen`);
    assert.equal(res.status, 401);
  });

  test('登录订阅 kitchen → SSE 头 + connected', async () => {
    const res = await fetch(`${baseUrl}/api/stream/kitchen`, {
      headers: { Cookie: cookie, Accept: 'text/event-stream' },
    });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/event-stream/);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const { value } = await reader.read();
    const first = decoder.decode(value);
    assert.ok(first.includes(': connected'), `首帧应含 connected: ${first}`);
    reader.cancel();
  });

  test('下单 → kitchen 流收到 order:new', async () => {
    // 先打开 kitchen 流
    const streamRes = await fetch(`${baseUrl}/api/stream/kitchen`, {
      headers: { Cookie: cookie },
    });
    const reader = streamRes.body.getReader();
    const decoder = new TextDecoder();
    // 读掉 connected 帧
    await reader.read();

    // 下单（住客匿名会话）
    const orderRes = await req('POST', '/api/orders', {
      body: { room: '207', items: [{ id: 'sse-test-dish', qty: 1 }] },
    });
    assert.equal(orderRes.status, 201);
    assert.equal(orderRes.body.room, '207');

    // 应在 SSE 流中收到 order:new（带超时保护）
    const frame = await readUntilEvent(reader, decoder, 'order:new', 3000);
    assert.ok(frame, '应在 3s 内收到 order:new');
    const data = extractData(frame);
    assert.equal(data.id, orderRes.body.id);
    assert.equal(data.status, 'pending');

    reader.cancel();
  });

  test('流转状态 → kitchen 流收到 order:update', async () => {
    const streamRes = await fetch(`${baseUrl}/api/stream/kitchen`, {
      headers: { Cookie: cookie },
    });
    const reader = streamRes.body.getReader();
    const decoder = new TextDecoder();
    await reader.read();

    const orderRes = await req('POST', '/api/orders', {
      body: { room: '208', items: [{ id: 'sse-test-dish', qty: 2 }] },
    });
    const patchRes = await req('PATCH', `/api/kitchen/tickets/${orderRes.body.id}/status`, {
      body: { status: 'cooking' },
      cookie,
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.status, 'cooking');

    const frame = await readUntilEvent(reader, decoder, 'order:update', 3000);
    assert.ok(frame, '应在 3s 内收到 order:update');
    const data = extractData(frame);
    assert.equal(data.status, 'cooking');

    reader.cancel();
  });

  test('住客订阅本会话流 → 收到 order:status', async () => {
    // 先用一个普通请求建立 session（拿到 cookie），再订阅 + 下单复用同一 session
    const probe = await req('GET', '/api/orders/history');
    const guestCookie = probe.setCookie.find((c) => c.startsWith('rl_session=')) || '';
    assert.ok(guestCookie, '应能通过 history 请求种下 session cookie');

    // 用同一 session 订阅 SSE
    const streamRes = await fetch(`${baseUrl}/api/stream/orders`, {
      headers: { Cookie: guestCookie },
    });
    assert.equal(streamRes.status, 200);
    const reader = streamRes.body.getReader();
    const decoder = new TextDecoder();
    await reader.read();

    // 用同一 session 下单 → guest channel 会推送
    const orderRes = await req('POST', '/api/orders', {
      body: { room: '209', items: [{ id: 'sse-test-dish', qty: 1 }] },
      cookie: guestCookie,
    });
    assert.equal(orderRes.status, 201);

    const frame = await readUntilEvent(reader, decoder, 'order:status', 3000);
    assert.ok(frame, '住客流应在 3s 内收到 order:status');
    const data = extractData(frame);
    assert.equal(data.id, orderRes.body.id);

    reader.cancel();
  });
});

/** 从 reader 读到指定 event 名的帧，或超时返回 null */
async function readUntilEvent(reader, decoder, eventName, timeoutMs) {
  const start = Date.now();
  let buffer = '';
  while (Date.now() - start < timeoutMs) {
    let read;
    try {
      read = await Promise.race([
        reader.read(),
        new Promise((resolve) => setTimeout(() => resolve('__timeout__'), 500)),
      ]);
    } catch {
      continue;
    }
    if (read === '__timeout__') continue; // 这一轮没数据，继续等（总超时由外层控制）
    if (!read || read.done) continue;
    buffer += decoder.decode(read.value, { stream: true });
    // 按事件块（双换行分隔）扫描
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() || '';
    for (const block of blocks) {
      if (block.startsWith(`event: ${eventName}`) || block.includes(`\nevent: ${eventName}`)) {
        return block;
      }
    }
  }
  return null;
}

function extractData(block) {
  const m = block.match(/^data: (.+)$/m);
  if (!m) throw new Error('帧无 data 行: ' + block);
  return JSON.parse(m[1]);
}
