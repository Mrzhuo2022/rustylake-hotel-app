/**
 * zipStore.js —— 无依赖 ZIP 打包（method 0 Store，不压缩）
 *
 * 足够导出一堆小 SVG；Windows / macOS / 浏览器均可打开。
 *
 *   import { buildZip } from './zipStore.js';
 *   const buf = buildZip([{ name: 'a.svg', data: '<svg…>' }]);
 */

import { Buffer } from 'node:buffer';
import { crc32 } from 'node:zlib';

function u16(n) {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n & 0xffff, 0);
  return b;
}

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0, 0);
  return b;
}

function dosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate =
    ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { dosTime, dosDate };
}

/**
 * @param {{ name: string, data: string | Buffer }[]} files
 * @returns {Buffer}
 */
export function buildZip(files) {
  const { dosTime, dosDate } = dosDateTime();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(String(file.name).replace(/\\/g, '/'), 'utf8');
    const data = Buffer.isBuffer(file.data) ? file.data : Buffer.from(String(file.data), 'utf8');
    const crc = crc32(data) >>> 0;
    const size = data.length;

    // Local file header
    const localHeader = Buffer.concat([
      u32(0x04034b50), // signature
      u16(20), // version needed
      u16(0), // flags
      u16(0), // compression = store
      u16(dosTime),
      u16(dosDate),
      u32(crc),
      u32(size),
      u32(size),
      u16(name.length),
      u16(0), // extra length
      name,
      data,
    ]);
    localParts.push(localHeader);

    // Central directory header
    const centralHeader = Buffer.concat([
      u32(0x02014b50),
      u16(20), // version made by
      u16(20), // version needed
      u16(0),
      u16(0),
      u16(dosTime),
      u16(dosDate),
      u32(crc),
      u32(size),
      u32(size),
      u16(name.length),
      u16(0), // extra
      u16(0), // comment
      u16(0), // disk start
      u16(0), // internal attrs
      u32(0), // external attrs
      u32(offset),
      name,
    ]);
    centralParts.push(centralHeader);
    offset += localHeader.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const end = Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(files.length),
    u16(files.length),
    u32(centralDir.length),
    u32(offset),
    u16(0), // comment length
  ]);

  return Buffer.concat([...localParts, centralDir, end]);
}
