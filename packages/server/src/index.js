/**
 * 锈湖旅馆 Phase 2 后端入口
 *
 * 启动：
 *   npm --workspace @rustylake/server run dev   (node --watch)
 *   npm --workspace @rustylake/server run start
 *
 * 路由总览：
 *   GET    /api/health
 *   GET    /api/menu
 *   GET    /api/menu/categories
 *   GET    /api/menu/:id
 *   POST   /api/orders              { room, items }
 *   GET    /api/orders/last
 *   GET    /api/orders/history
 *   POST   /api/kitchen/login       { passphrase }
 *   POST   /api/kitchen/logout
 *   GET    /api/kitchen/session
 *   GET    /api/kitchen/tickets
 *   GET    /api/kitchen/orders
 *   PATCH  /api/kitchen/tickets/:id/status   { status }
 *   GET    /api/kitchen/stats
 *   GET    /api/stream/kitchen           SSE 后厨实时流（需登录）
 *   GET    /api/stream/orders            SSE 住客实时流（cookie session）
 *   GET    /api/admin/tables/qr.zip
 *   GET    /api/admin/tables/qr-print
 *   GET    /api/admin/categories
 *   POST   /api/admin/categories
 *   PATCH  /api/admin/categories/:key
 *   DELETE /api/admin/categories/:key
 *   POST   /api/admin/categories/reorder
 *   GET    /api/admin/dishes
 *   POST   /api/admin/dishes
 *   PATCH  /api/admin/dishes/:id
 *   DELETE /api/admin/dishes/:id
 */

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';

import { getDb, closeDb } from './db.js';
import { errorHandler, HttpError, purgeExpiredSessions } from './util.js';
import { networkInterfaces } from 'node:os';
import menuRoutes from './routes/menu.js';
import ordersRoutes from './routes/orders.js';
import kitchenRoutes from './routes/kitchen.js';
import adminRoutes from './routes/admin.js';
import sseRoutes from './routes/sse.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT) || 8787;
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

// 在所有路由使用之前声明模式开关，避免 TDZ
const isProd = process.env.NODE_ENV === 'production';
const serveStatic = process.env.SERVE_STATIC !== undefined
  ? process.env.SERVE_STATIC === '1'
  : isProd;

// Cookie 签名密钥：用于 signed cookie；未配置时回退到开发默认值并警告
const COOKIE_SECRET = process.env.COOKIE_SECRET || 'dev-only-cookie-secret-change-me';
if (isProd && (!process.env.COOKIE_SECRET || process.env.COOKIE_SECRET === 'change-me-to-a-long-random-string')) {
  console.warn('  ⚠ 生产环境请设置强随机 COOKIE_SECRET，否则 cookie 签名可被伪造');
}

// 自动检测局域网 IP（开发模式下用于二维码默认地址，方便同 WiFi 设备扫码）
const detectedIP = (() => {
  try {
    const interfaces = networkInterfaces();
    const ips = [];
    for (const [, addrs] of Object.entries(interfaces)) {
      for (const addr of addrs || []) {
        if (addr.internal || addr.family !== 'IPv4') continue;
        if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(addr.address)) {
          ips.push(addr.address);
        }
      }
    }
    return ips.find((ip) => ip.startsWith('192.168.')) || ips[0] || null;
  } catch {
    return null;
  }
})();

const app = express();

/* ---------- 中间件 ---------- */
// 反代（nginx 等）场景：信任第一层代理，使 req.ip / X-Forwarded-For 可信
// TRUST_PROXY=0 可关闭；数字 = hop 数；true = 信任所有（仅本地开发）
const trustProxyEnv = process.env.TRUST_PROXY;
if (trustProxyEnv === '0' || trustProxyEnv === 'false') {
  app.set('trust proxy', false);
} else if (trustProxyEnv === 'true' || trustProxyEnv === '1') {
  app.set('trust proxy', true);
} else if (trustProxyEnv && /^\d+$/.test(trustProxyEnv)) {
  app.set('trust proxy', Number(trustProxyEnv));
} else {
  // 默认：生产信任 1 层；开发不信任（直接读 socket）
  app.set('trust proxy', isProd ? 1 : false);
}

app.use(express.json({ limit: '32kb' }));
app.use(cookieParser(COOKIE_SECRET));
app.use(
  cors({
    origin: CORS_ORIGIN === '*' ? true : CORS_ORIGIN.split(',').map((s) => s.trim()),
    credentials: true,
  }),
);

// 请求日志（轻量）：健康检查不记录，避免被 K8s/uptime 探活刷屏
const LOG_SKIP = new Set(['/api/health']);
app.use((req, _res, next) => {
  if (req.path.startsWith('/api') && !LOG_SKIP.has(req.path)) {
    console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  }
  next();
});

/* ---------- 健康检查 ---------- */
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    time: Date.now(),
    service: 'rustylake-hotel-server',
    mode: serveStatic ? 'production' : 'development',
    serveStatic,
  });
});

/* ---------- 业务路由 ---------- */
app.use('/api/menu', menuRoutes);
app.use('/api/stream', sseRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/kitchen', kitchenRoutes);
app.use('/api/admin', adminRoutes);

/* ---------- 静态前端托管 ----------
 *
 * 后台直接内置在 Express 中：开发/生产始终由 8787 的 /admin/ 提供，
 * 不再启动独立 Vite 应用，也不占用 5175。
 *
 * 住客/后厨：
 *   - 开发（npm run dev:all）：分别使用 5173/5174 的 Vite dev server。
 *   - 生产（npm start）：由 8787 同源托管构建后的 dist。
 *
 * isProd / serveStatic 已在第 46-49 行声明，此处直接使用。
 */

const adminPublic = join(__dirname, '../public/admin');
app.use('/admin', express.static(adminPublic));
// 后台可视化图标选择器：直接复用 shared 手绘 SVG（ES module）
const sharedSrc = join(__dirname, '../../shared/src');
app.use('/shared', express.static(sharedSrc));

const guestDist = join(__dirname, '../../guest/dist');
const kitchenDist = join(__dirname, '../../kitchen/dist');
const guestIndex = join(guestDist, 'index.html');
const kitchenIndex = join(kitchenDist, 'index.html');
const hasGuest = existsSync(guestIndex);
const hasKitchen = existsSync(kitchenIndex);

if (serveStatic && hasGuest) {
  app.use(express.static(guestDist));
}
if (serveStatic && hasKitchen) {
  app.use('/kitchen', express.static(kitchenDist));
}

/* SPA fallback：仅生产模式生效；开发时住客/后厨走 Vite。 */
if (serveStatic) {
  app.get(/^\/(?!kitchen|admin|api).*/, (req, res, next) => {
    if (req.method !== 'GET') return next();
    if (hasGuest) {
      res.sendFile(guestIndex);
    } else {
      // 未构建时根路径仍能到达后台，而不是显示 404 JSON
      res.redirect('/admin/');
    }
  });
  app.get('/kitchen/*', (_req, res) => {
    if (hasKitchen) res.sendFile(kitchenIndex);
    else res.status(404).json({ error: 'kitchen dist not built — 请先执行 npm run build' });
  });
} else {
  // 开发时访问 server 根地址，直接进入同端口后台。
  app.get('/', (_req, res) => res.redirect('/admin/'));
}

/* ---------- 404 + 错误处理 ---------- */
app.use((_req, _res, next) => next(new HttpError(404, 'Not Found')));
app.use(errorHandler);

/* ---------- 启动 ---------- */
// 提前建表 + 自动 seed（首次）
getDb();
function ensureSeeded() {
  const db = getDb();
  const devPort = serveStatic ? '' : ':5173';
  const defaultGuestUrl = serveStatic
    ? `http://localhost:${PORT}`
    : (detectedIP ? `http://${detectedIP}${devPort}` : 'http://localhost:5173');
  const obsoleteDefault = serveStatic ? 'http://localhost:5173' : `http://localhost:${PORT}`;
  const n = db.prepare('SELECT COUNT(*) AS n FROM dishes').get().n;
  if (n === 0) {
    // 首次 seed 要跟随当前运行模式；显式配置的 GUEST_BASE_URL 优先。
    if (!process.env.GUEST_BASE_URL) process.env.GUEST_BASE_URL = defaultGuestUrl;
    import('./seed.js').catch((e) => console.warn('[seed] 自动种子失败，请手动 npm run seed:', e.message));
  }

  // 仅迁移我们自己的 localhost 默认值；用户手填的局域网 IP/域名绝不覆盖。
  db.prepare(
    `UPDATE settings SET value = ?, updated_at = ?
     WHERE key = 'guest_base_url' AND value = ?`,
  ).run(defaultGuestUrl, Date.now(), obsoleteDefault);

  // 清理过期住客会话，防止 sessions 表无限增长
  try {
    const purged = purgeExpiredSessions();
    if (purged > 0) console.log(`  [startup] 已清理 ${purged} 条过期会话`);
  } catch (e) {
    console.warn('  [startup] 清理会话失败:', e.message);
  }
}
ensureSeeded();

const server = app.listen(PORT, () => {
  console.log(`\n  🦌 锈湖旅馆后端已启动`);
  console.log(`     http://localhost:${PORT}`);
  console.log(`     健康检查 ${PORT}/api/health`);
  if (serveStatic) {
    console.log(`     住客端  http://localhost:${PORT}/        （同源托管 dist）`);
    console.log(`     后厨端  http://localhost:${PORT}/kitchen/ （同源托管 dist）`);
  } else {
    console.log(`     住客端  http://localhost:5173/ （Vite dev）`);
    console.log(`     后厨端  http://localhost:5174/ （Vite dev）`);
    if (detectedIP) {
      console.log(`     局域网  http://${detectedIP}:${PORT}/admin/ （扫码默认目标 http://${detectedIP}:5173/）`);
    }
  }
  console.log(`     后台端  http://localhost:${PORT}/admin/   （Express 内置，同端口）`);
  console.log(`     后厨口令 ${process.env.KITCHEN_PASSPHRASE ? '已配置' : '使用默认值（请尽快修改）'}\n`);
});

/* ---------- 优雅关闭：SIGTERM/SIGINT 时停接新连接、等正在处理的请求、关 DB ---------- */
let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return; // 防止重复触发
  shuttingDown = true;
  console.log(`\n  [shutdown] 收到 ${signal}，正在关闭…`);

  // 1. 停止接受新连接；给在途请求最多 10s
  server.close((err) => {
    if (err) console.error('  [shutdown] server.close 出错:', err.message);
    else console.log('  [shutdown] HTTP 已停止接受连接');

    // 2. 关闭 DB（WAL 模式下 close 会 flush）
    try {
      closeDb();
      console.log('  [shutdown] DB 已关闭');
    } catch (e) {
      // DB 未初始化或已关，忽略
    }

    console.log('  [shutdown] 再见 👋\n');
    process.exit(0);
  });

  // 兜底：10s 还没关完就强退
  setTimeout(() => {
    console.error('  [shutdown] 超时强退');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
