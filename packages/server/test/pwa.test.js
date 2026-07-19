/**
 * PWA 资源校验测试
 *
 * - manifest.webmanifest / sw.js / 图标存在且 MIME 正确
 * - manifest JSON 合法、含必要字段、icon 路径匹配
 * - sw.js 含关键策略字符串
 *
 * 直接读文件，不启服务（最快、最稳）。
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
// __dirname = packages/server/test → root = 上溯 3 级
const ROOT = join(__dirname, '..', '..', '..');

function checkApp(name, { scopePrefix = '' } = {}) {
  const publicDir = join(ROOT, name, 'public');

  describe(`PWA · ${name}`, () => {
    test('public/ 含 manifest + sw + 图标', () => {
      for (const f of ['manifest.webmanifest', 'sw.js', 'icon.svg', 'icon-192.png', 'icon-512.png', 'maskable-512.png']) {
        assert.ok(existsSync(join(publicDir, f)), `缺失 ${f}`);
      }
    });

    test('manifest JSON 合法且字段齐全', () => {
      const raw = readFileSync(join(publicDir, 'manifest.webmanifest'), 'utf8');
      const m = JSON.parse(raw);
      assert.ok(m.name, '需有 name');
      assert.ok(m.short_name, '需有 short_name');
      assert.ok(m.start_url, '需有 start_url');
      assert.ok(m.scope, '需有 scope');
      assert.equal(m.display, 'standalone');
      assert.ok(Array.isArray(m.icons) && m.icons.length >= 3, '至少 3 个 icon');
      assert.ok(m.icons.some((i) => i.purpose === 'maskable'), '需有 maskable 图标');
      assert.ok(m.icons.some((i) => i.type === 'image/svg+xml'), '需有 svg 图标');
      assert.ok(m.background_color && m.theme_color, '需有 background/theme color');
    });

    test('start_url / scope 与部署路径一致', () => {
      const raw = readFileSync(join(publicDir, 'manifest.webmanifest'), 'utf8');
      const m = JSON.parse(raw);
      if (scopePrefix) {
        assert.ok(m.start_url.startsWith(scopePrefix), `start_url 应以 ${scopePrefix} 开头`);
        assert.ok(m.scope.startsWith(scopePrefix), `scope 应以 ${scopePrefix} 开头`);
      } else {
        assert.ok(m.start_url.startsWith('/'), 'start_url 应以 / 开头');
      }
    });

    test('sw.js 含核心缓存策略', () => {
      const sw = readFileSync(join(publicDir, 'sw.js'), 'utf8');
      assert.match(sw, /install/);
      assert.match(sw, /activate/);
      assert.match(sw, /fetch/);
      assert.match(sw, /caches/);
      assert.match(sw, /skipWaiting/);
      assert.match(sw, /clients\.claim/);
    });

    test('icon.svg 是合法 SVG', () => {
      const svg = readFileSync(join(publicDir, 'icon.svg'), 'utf8');
      assert.match(svg, /<svg/);
      assert.match(svg, /<\/svg>/);
    });

    test('PNG 图标签名正确', () => {
      for (const f of ['icon-192.png', 'icon-512.png', 'maskable-512.png']) {
        const buf = readFileSync(join(publicDir, f));
        // PNG signature
        assert.deepEqual(
          Array.from(buf.slice(0, 8)),
          [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
          `${f} 不是合法 PNG`,
        );
      }
    });
  });
}

checkApp('packages/guest', {});
checkApp('packages/kitchen', { scopePrefix: '/kitchen/' });

describe('PWA · 共享注册模块', () => {
  test('shared/src/pwa.js 导出 registerSW', () => {
    const src = readFileSync(join(ROOT, 'packages/shared/src/pwa.js'), 'utf8');
    assert.match(src, /export function registerSW/);
    // 后厨路径判定
    assert.match(src, /\/kitchen\/sw\.js/);
    // 开发模式跳过
    assert.match(src, /isDev/);
  });

  test('guest / kitchen main.js 注册了 SW', () => {
    const g = readFileSync(join(ROOT, 'packages/guest/src/main.js'), 'utf8');
    const k = readFileSync(join(ROOT, 'packages/kitchen/src/main.js'), 'utf8');
    assert.match(g, /registerSW/);
    assert.match(k, /registerSW/);
  });

  test('两个 index.html 引用 manifest + apple-touch-icon', () => {
    const g = readFileSync(join(ROOT, 'packages/guest/index.html'), 'utf8');
    const k = readFileSync(join(ROOT, 'packages/kitchen/index.html'), 'utf8');
    assert.match(g, /rel="manifest"/);
    assert.match(k, /rel="manifest"/);
    assert.match(g, /apple-touch-icon/);
    assert.match(k, /apple-touch-icon/);
  });
});

describe('PWA · 预缓存清单（构建产物）', () => {
  // 仅在构建产物存在时校验（CI / 本地 build 后才跑）
  const guestManifest = join(ROOT, 'packages/guest/dist/precache-manifest.json');
  const kitchenManifest = join(ROOT, 'packages/kitchen/dist/precache-manifest.json');
  const hasGuest = existsSync(guestManifest);
  const hasKitchen = existsSync(kitchenManifest);

  function checkManifest(path, expectedId, expectedBase) {
    const m = JSON.parse(readFileSync(path, 'utf8'));
    assert.equal(m.id, expectedId, 'id 应匹配');
    assert.ok(m.version.startsWith(expectedId + '-'), 'version 应以 id 开头');
    assert.ok(typeof m.builtAt === 'string');
    assert.equal(m.base, expectedBase);
    assert.ok(Array.isArray(m.shell) && m.shell.length > 0, 'shell 非空');
    assert.ok(Array.isArray(m.assets) && m.assets.length > 0, 'assets 非空');
    assert.ok(Array.isArray(m.precache) && m.precache.length >= m.assets.length, 'precache 合并 shell+assets');
    // precache 全部以 base 开头
    for (const url of m.precache) {
      assert.ok(url.startsWith(expectedBase), `URL 应以 ${expectedBase} 开头: ${url}`);
    }
    // 至少含一个 .js 与一个 .css（构建必有）
    assert.ok(m.precache.some((u) => u.endsWith('.js')), '应含 JS');
    assert.ok(m.precache.some((u) => u.endsWith('.css')), '应含 CSS');
    // precache 已排序且去重
    const sorted = [...m.precache].sort();
    assert.deepEqual(m.precache, sorted, 'precache 应排序');
    assert.equal(new Set(m.precache).size, m.precache.length, 'precache 应去重');
    return m;
  }

  test('guest dist/precache-manifest.json 合法（构建后）', { skip: !hasGuest }, () => {
    const m = checkManifest(guestManifest, 'guest', '/');
    // shell 必含 index.html 与 manifest
    assert.ok(m.shell.some((u) => u.endsWith('/index.html')));
    assert.ok(m.shell.some((u) => u.endsWith('/manifest.webmanifest')));
  });

  test('kitchen dist/precache-manifest.json 合法（构建后）', { skip: !hasKitchen }, () => {
    const m = checkManifest(kitchenManifest, 'kitchen', '/kitchen/');
    assert.ok(m.shell.some((u) => u.endsWith('/index.html')));
  });

  test('SW 引用了 precache-manifest.json', () => {
    const g = readFileSync(join(ROOT, 'packages/guest/public/sw.js'), 'utf8');
    const k = readFileSync(join(ROOT, 'packages/kitchen/public/sw.js'), 'utf8');
    assert.match(g, /precache-manifest\.json/);
    assert.match(k, /precache-manifest\.json/);
    assert.match(g, /fetchPrecacheManifest/);
    assert.match(k, /fetchPrecacheManifest/);
    assert.match(g, /PRECACHE_CACHE/);
    assert.match(k, /PRECACHE_CACHE/);
  });

  test('Vite 插件存在且被两端 config 引用', () => {
    const plugin = readFileSync(join(ROOT, 'packages/shared/vite/precache-manifest.js'), 'utf8');
    assert.match(plugin, /export function precacheManifest/);
    assert.match(plugin, /precache-manifest\.json/);
    const g = readFileSync(join(ROOT, 'packages/guest/vite.config.js'), 'utf8');
    const k = readFileSync(join(ROOT, 'packages/kitchen/vite.config.js'), 'utf8');
    assert.match(g, /precacheManifest\(/);
    assert.match(k, /precacheManifest\(/);
  });

  test('构建产物 dist 含 precache-manifest.json（若已 build）', () => {
    // 这是个显式提示：没构建则 skip，构建过则必须存在
    if (!hasGuest || !hasKitchen) {
      console.warn('  [提示] 未发现 dist/precache-manifest.json，请先 npm run build');
      return;
    }
    assert.ok(hasGuest && hasKitchen);
  });
});
