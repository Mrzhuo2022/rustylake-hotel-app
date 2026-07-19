/**
 * pwa.js —— Service Worker 注册（共享）
 *
 * 生产环境（同源托管）注册 /sw.js（住客）或 /kitchen/sw.js（后厨）。
 * 开发模式（Vite 5173/5174）不注册，避免缓存干扰 HMR。
 *
 * 用法：
 *   import { registerSW } from '@rustylake/shared/pwa';
 *   registerSW(); // 自动按 location.pathname 决定 sw 路径
 */

export function registerSW() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (!('serviceWorker' in navigator)) return;

  // 后厨部署在 /kitchen/ 下，SW 路径必须在该 scope 内
  const isKitchen = window.location.pathname.startsWith('/kitchen');
  // 开发模式（非同源托管 / Vite dev）跳过
  const isDev =
    window.location.port === '5173' ||
    window.location.port === '5174' ||
    process.env && process.env.NODE_ENV === 'development';
  if (isDev) return;

  const swUrl = isKitchen ? '/kitchen/sw.js' : '/sw.js';
  const swScope = isKitchen ? '/kitchen/' : '/';

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(swUrl, { scope: swScope })
      .then((reg) => {
        // 检测到新版本：提示用户刷新（这里只 console，不打扰）
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'activated' && navigator.serviceWorker.controller) {
              console.info('[pwa] 新版已激活');
            }
          });
        });
      })
      .catch((err) => {
        console.warn('[pwa] SW 注册失败', err);
      });
  });
}
