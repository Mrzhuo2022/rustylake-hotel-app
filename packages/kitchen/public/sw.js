/**
 * 后厨端 Service Worker
 *
 * 后厨的核心数据（工单、统计）必须实时，不能缓存。
 * SW 只做两件事：
 *   - app shell 预缓存（断网时仍能打开看板外壳，登录页可访问）
 *   - 静态资源 cache-first（离线加速）
 *
 * 一切 /api/* 与 /api/stream/* 都走网络，断网就断数据。
 */

const VERSION = 'kitchen-v1';
const SHELL_CACHE = `${VERSION}-shell`;
const PRECACHE_CACHE = `${VERSION}-precache`;
const SCOPE = self.registration ? self.registration.scope : '/kitchen/';
const APP_SHELL = ['index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png'];

/** 拉取构建期注入的预缓存清单 */
async function fetchPrecacheManifest() {
  try {
    const res = await fetch(new URL('precache-manifest.json', SCOPE), { cache: 'no-store' });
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
      const cache = await caches.open(SHELL_CACHE);
      try {
        await cache.addAll(APP_SHELL.map((p) => new URL(p, SCOPE).href));
      } catch {
        /* 部分缺失不阻塞 */
      }
      // 构建期注入的预缓存清单（加速首次加载）
      const manifest = await fetchPrecacheManifest();
      if (manifest) {
        const precache = await caches.open(PRECACHE_CACHE);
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
  if (url.origin !== self.location.origin) return;
  if (req.method !== 'GET') return;

  // 所有 API（含 SSE）一律走网络
  if (url.pathname.startsWith('/api/')) return;

  // 导航：network-first，离线回退 index.html
  if (req.mode === 'navigate') {
    event.respondWith(networkFirstHtml(req));
    return;
  }

  // 静态资源 cache-first
  event.respondWith(cacheFirst(req, SHELL_CACHE));
});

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
    const index = await caches.match('index.html');
    if (index) return index;
    throw e;
  }
}

async function cacheFirst(req, cacheName) {
  const precache = await caches.open(PRECACHE_CACHE);
  let cached = await precache.match(req);
  if (!cached) {
    const cache = await caches.open(cacheName);
    cached = await cache.match(req);
  }
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (res && res.ok) {
      const cache = await caches.open(cacheName);
      cache.put(req, res.clone());
    }
    return res;
  } catch (e) {
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
