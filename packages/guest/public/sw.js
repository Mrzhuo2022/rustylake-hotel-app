/**
 * 住客端 Service Worker
 *
 * 策略：
 *   - install：预缓存 app shell（index.html + 图标），跳过等待
 *   - activate：清理旧版本缓存，接管客户端
 *   - /api/menu*  (GET)：network-first，离线回退到缓存（菜单可离线浏览）
 *   - /api/stream/*：仅网络，绝不缓存（SSE 流）
 *   - POST /api/orders：仅网络（下单必须真上后端），离线则失败
 *   - 静态资源（同源 .js/.css/.png/.svg/.woff...）：cache-first，回退网络
 *   - 导航请求 (HTML)：network-first，离线回退 index.html（SPA fallback）
 */

const VERSION = 'guest-v1';
const SHELL_CACHE = `${VERSION}-shell`;
const MENU_CACHE = `${VERSION}-menu`;
const PRECACHE_CACHE = `${VERSION}-precache`;
const APP_SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg', '/icon-192.png'];

const MENU_PATTERN = /\/api\/menu(\/|$|\?)/;
const STREAM_PATTERN = /\/api\/stream\//;
const ORDER_PATTERN = /\/api\/orders/;

/** 解析相对 SW scope 的 URL */
function scopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

/** 拉取构建期注入的预缓存清单（dist/precache-manifest.json） */
async function fetchPrecacheManifest() {
  try {
    const res = await fetch(scopeUrl('precache-manifest.json'), { cache: 'no-store' });
    if (!res.ok) return null;
    const json = await res.json();
    return Array.isArray(json.precache) ? json : null;
  } catch {
    return null;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // 1) 基础 app shell
      const cache = await caches.open(SHELL_CACHE);
      try {
        await cache.addAll(APP_SHELL);
      } catch {
        /* 部分资源缺失不阻塞 */
      }
      // 2) 构建期注入的预缓存清单（加速首次加载）
      const manifest = await fetchPrecacheManifest();
      if (manifest) {
        const precache = await caches.open(PRECACHE_CACHE);
        // 单个失败不拖垮整体（addAll 是全有全无）
        await Promise.all(
          manifest.precache.map(async (url) => {
            try {
              const res = await fetch(url);
              if (res && res.ok) await precache.put(url, res);
            } catch {
              /* 单个失败忽略 */
            }
          }),
        );
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => !k.startsWith(VERSION))
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // 仅处理同源
  if (url.origin !== self.location.origin) return;

  // 非 GET 一律放行网络（下单、状态流转、admin 写操作）
  if (req.method !== 'GET') {
    return;
  }

  // SSE 流：不拦截，交给浏览器
  if (STREAM_PATTERN.test(url.pathname)) return;

  // 菜单 API：network-first，离线回退缓存
  if (MENU_PATTERN.test(url.pathname)) {
    event.respondWith(networkFirst(req, MENU_CACHE));
    return;
  }

  // 其余 /api/*（health、orders 历史、kitchen tickets...）：仅网络，失败即失败
  // orders 历史在离线时返回空也比返回陈旧数据好（避免误导下单）
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // 导航请求：network-first，离线回退 index.html
  if (req.mode === 'navigate') {
    event.respondWith(networkFirstHtml(req));
    return;
  }

  // 静态资源：cache-first
  event.respondWith(cacheFirst(req, SHELL_CACHE));
});

async function networkFirst(req, cacheName) {
  try {
    const res = await fetch(req);
    if (res && res.ok) {
      const cache = await caches.open(cacheName);
      cache.put(req, res.clone());
    }
    return res;
  } catch (e) {
    const cached = await caches.match(req);
    if (cached) return cached;
    // 菜单整体离线兜底：尝试匹配任意 /api/menu 列表结果
    const cache = await caches.open(cacheName);
    const any = await cache.keys();
    for (const k of any) {
      if (/\/api\/menu/.test(new URL(k.url).pathname)) {
        const fallback = await cache.match(k);
        if (fallback) return fallback;
      }
    }
    throw e;
  }
}

async function networkFirstHtml(req) {
  try {
    const res = await fetch(req);
    if (res && res.ok) {
      const cache = await caches.open(SHELL_CACHE);
      cache.put(req, res.clone());
    }
    return res;
  } catch (e) {
    const cached = await caches.match(req);
    if (cached) return cached;
    const index = await caches.match('/index.html');
    if (index) return index;
    throw e;
  }
}

async function cacheFirst(req, cacheName) {
  // 先查预缓存（含构建期注入的全部 hashed 资源），再查常规 shell 缓存
  const precache = await caches.open(PRECACHE_CACHE);
  let cached = await precache.match(req);
  if (!cached) {
    const cache = await caches.open(cacheName);
    cached = await cache.match(req);
  }
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (res && res.ok && (res.type === 'basic' || res.type === 'cors')) {
      const cache = await caches.open(cacheName);
      cache.put(req, res.clone());
    }
    return res;
  } catch (e) {
    // 离线且无缓存：返回一个最小占位（避免页面崩溃）
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

// 允许页面主动触发更新（postMessage { type: 'SKIP_WAITING' }）
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
