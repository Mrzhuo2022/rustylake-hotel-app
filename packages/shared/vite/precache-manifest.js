/**
 * vite/precache-manifest.js —— 构建后注入 SW 预缓存清单
 *
 * 在 build 完成时扫描 dist/，收集 app shell + 所有 hashed asset，
 * 写出 dist/precache-manifest.json：
 *
 *   {
 *     "version": "<pkg>-<timestamp>",
 *     "assets": ["/assets/index-Abc.js", "/assets/index-Xyz.css", ...],
 *     "shell": ["/", "/index.html", "/manifest.webmanifest", "/icon.svg", ...]
 *   }
 *
 * SW 在 install 时 fetch 这个 JSON 并 cache.addAll，加速首次加载
 * （首次访问即把全部 JS/CSS 预热到 Cache Storage）。
 *
 * 用法（vite.config.js）：
 *   import { precacheManifest } from '@rustylake/shared/vite/precache-manifest.js';
 *   plugins: [vue(), precacheManifest({ id: 'guest' })]
 */

import { readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, posix, sep } from 'node:path';

const DEFAULT_SHELL = [
  'index.html',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'maskable-512.png',
];

const PRECACHE_ASSET_EXT = new Set(['.js', '.mjs', '.css', '.woff', '.woff2', '.png', '.svg', '.jpg', '.jpeg', '.webp']);

function toUrlPath(rootDir, base, absPath) {
  let rel = relative(rootDir, absPath).split(sep).join(posix.sep);
  // base 形如 '/' 或 '/kitchen/'，rel 不含前导 /
  return (base.endsWith('/') ? base : base + '/') + rel;
}

export function precacheManifest(options = {}) {
  const id = options.id || 'app';
  const extraShell = options.extraShell || [];
  // 路径前缀（由 vite base 决定）。插件内用 config 解析。
  let resolvedConfig = null;

  return {
    name: 'rustylake-precache-manifest',
    apply: 'build',
    configResolved(cfg) {
      resolvedConfig = cfg;
    },
    writeBundle() {
      const outDir = resolvedConfig.build.outDir;
      const absOut = resolvedConfig.root
        ? join(resolvedConfig.root, outDir)
        : outDir;
      if (!existsSync(absOut)) {
        console.warn(`[precache-manifest] outDir 不存在: ${absOut}，跳过`);
        return;
      }
      const base = resolvedConfig.base || '/';

      // 1. app shell（相对 outDir 根的静态文件）
      const shell = [];
      for (const f of [...DEFAULT_SHELL, ...extraShell]) {
        if (existsSync(join(absOut, f))) shell.push(toUrlPath(absOut, base, join(absOut, f)));
      }

      // 2. 扫描 assets/ 子目录的全部带哈希产物
      const assets = [];
      const assetsDir = resolvedConfig.build.assetsDir || 'assets';
      const absAssetsDir = join(absOut, assetsDir);
      if (existsSync(absAssetsDir)) {
        const stack = [absAssetsDir];
        while (stack.length) {
          const dir = stack.pop();
          for (const name of readdirSync(dir)) {
            const abs = join(dir, name);
            const st = statSync(abs);
            if (st.isDirectory()) {
              stack.push(abs);
              continue;
            }
            const lower = name.toLowerCase();
            const dot = lower.slice(lower.lastIndexOf('.'));
            if (PRECACHE_ASSET_EXT.has(dot)) {
              assets.push(toUrlPath(absOut, base, abs));
            }
          }
        }
      }

      // 3. index.html 本身在 shell 中；额外把根导航 URL 也加进 shell（SW 导航兜底用）
      const manifest = {
        id,
        version: `${id}-${Date.now()}`,
        builtAt: new Date().toISOString(),
        base,
        shell,
        assets,
        // 所有需预缓存的 URL（去重、排序便于 diff）
        precache: Array.from(new Set([...shell, ...assets])).sort(),
      };

      const outPath = join(absOut, 'precache-manifest.json');
      writeFileSync(outPath, JSON.stringify(manifest, null, 2));
      console.log(`[precache-manifest] ${id}: ${manifest.precache.length} 个资源 → ${relative(process.cwd(), outPath)}`);
    },
  };
}
