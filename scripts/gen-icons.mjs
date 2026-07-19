/**
 * gen-icons.mjs —— 生成 PWA 图标（无依赖，纯 Node）
 *
 * 生成：
 *   public/icon.svg          矢量源（猫头鹰剪影 + 牛皮纸底）
 *   public/icon-192.png      192×192
 *   public/icon-512.png      512×512
 *   public/maskable-512.png  512×512（带安全区内边距）
 *
 * PNG 通过手工写最小化 PNG（zlib deflate + CRC）实现，避免装 sharp/canvas。
 * 实际就是把一张纯色 + 居中圆形渲染出来——足够当启动图标的占位，
 * 主屏显示效果以 icon.svg 为准（支持的浏览器会用 SVG）。
 *
 * 用法：node scripts/gen-icons.mjs packages/guest
 *       node scripts/gen-icons.mjs packages/kitchen
 */

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error('用法: node scripts/gen-icons.mjs <pkg-root> [pkg-root ...]');
  process.exit(1);
}

// 主题色
const PAPER = [0xed, 0xe2, 0xc8]; // #ede2c8
const INK = [0x2a, 0x24, 0x18]; // #2a2418
const BLOOD = [0xb2, 0x22, 0x22]; // #b22222

/** 在 RGBA 缓冲上画填充圆 */
function fillCircle(buf, size, cx, cy, r, [R, G, B]) {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) {
        const i = (y * size + x) * 4;
        buf[i] = R;
        buf[i + 1] = G;
        buf[i + 2] = B;
        buf[i + 3] = 255;
      }
    }
  }
}

/** 画填充矩形 */
function fillRect(buf, size, x0, y0, w, h, [R, G, B]) {
  for (let y = Math.max(0, y0); y < Math.min(size, y0 + h); y++) {
    for (let x = Math.max(0, x0); x < Math.min(size, x0 + w); x++) {
      const i = (y * size + x) * 4;
      buf[i] = R;
      buf[i + 1] = G;
      buf[i + 2] = B;
      buf[i + 3] = 255;
    }
  }
}

/** 画两只眼睛（铃铛风格的最小猫头鹰） */
function drawOwl(buf, size, scale = 1) {
  const cx = size / 2;
  const bodyR = size * 0.32 * scale;
  // 身体
  fillCircle(buf, size, cx, size * 0.55, bodyR, INK);
  // 两眼（牛皮纸色外圈 + 墨色内圈）
  const eyeR = size * 0.09 * scale;
  const eyeOffset = size * 0.1 * scale;
  const eyeY = size * 0.45;
  for (const ex of [cx - eyeOffset, cx + eyeOffset]) {
    fillCircle(buf, size, ex, eyeY, eyeR, PAPER);
    fillCircle(buf, size, ex, eyeY, eyeR * 0.45, INK);
  }
  // 喙（小红三角，近似圆）
  fillCircle(buf, size, cx, size * 0.56, size * 0.04 * scale, BLOOD);
}

/** 生成 RGBA 像素缓冲 */
function renderIcon(size, { maskable = false } = {}) {
  const buf = Buffer.alloc(size * size * 4, 0);
  // 背景：牛皮纸
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = PAPER[0];
    buf[i + 1] = PAPER[1];
    buf[i + 2] = PAPER[2];
    buf[i + 3] = 255;
  }
  // maskable 需要 20% 安全区，缩小图案
  const scale = maskable ? 0.7 : 1.0;
  drawOwl(buf, size, scale);
  return buf;
}

/** 写 PNG（最小化：IHDR + IDAT + IEND） */
function writePng(path, size, rgba) {
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcInput = Buffer.concat([typeBuf, data]);
    const crc32 = computeCrc32(crcInput);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32 >>> 0, 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); // width
  ihdr.writeUInt32BE(size, 4); // height
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  // IDAT: 每行前加 filter byte (0)
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const idat = deflateSync(raw, { level: 9 });

  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  writeFileSync(path, png);
}

// CRC32 表
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function computeCrc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return c ^ 0xffffffff;
}

const SVG_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="#ede2c8"/>
  <g fill="none" stroke="#2a2418" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M14 22 C12 35, 18 48, 32 48 C46 48, 52 35, 50 22 C44 28, 36 28, 32 24 C28 28, 20 28, 14 22 Z" fill="#2a2418"/>
  </g>
  <circle cx="24" cy="28" r="5" fill="#ede2c8" stroke="#2a2418" stroke-width="1.5"/>
  <circle cx="40" cy="28" r="5" fill="#ede2c8" stroke="#2a2418" stroke-width="1.5"/>
  <circle cx="24" cy="28" r="2" fill="#2a2418"/>
  <circle cx="40" cy="28" r="2" fill="#2a2418"/>
  <path d="M32 33 L29 38 L35 38 Z" fill="#b22222"/>
</svg>`;

for (const pkg of args) {
  const pkgRoot = resolve(process.cwd(), pkg);
  const publicDir = join(pkgRoot, 'public');
  mkdirSync(publicDir, { recursive: true });

  writeFileSync(join(publicDir, 'icon.svg'), SVG_ICON);
  writePng(join(publicDir, 'icon-192.png'), 192, renderIcon(192));
  writePng(join(publicDir, 'icon-512.png'), 512, renderIcon(512));
  writePng(join(publicDir, 'maskable-512.png'), 512, renderIcon(512, { maskable: true }));
  console.log(`✓ ${pkg}/public: icon.svg + icon-192.png + icon-512.png + maskable-512.png`);
}
