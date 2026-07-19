/**
 * zipStore 单元测试
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildZip } from '../src/zipStore.js';

describe('buildZip —— 无压缩 ZIP', () => {
  test('空列表仍产出合法 end-of-central-directory', () => {
    const buf = buildZip([]);
    assert.ok(buf.length >= 22);
    // EOCD signature at start for empty zip
    assert.equal(buf.readUInt32LE(0), 0x06054b50);
  });

  test('单文件含 local header + 数据 + central + eocd', () => {
    const buf = buildZip([{ name: 'hello.txt', data: 'hello' }]);
    assert.equal(buf.readUInt32LE(0), 0x04034b50); // local
    assert.ok(buf.includes(Buffer.from('hello.txt')));
    assert.ok(buf.includes(Buffer.from('hello')));
    // EOCD 在末尾
    assert.equal(buf.readUInt32LE(buf.length - 22), 0x06054b50);
  });

  test('多文件均可检索到文件名', () => {
    const buf = buildZip([
      { name: 'a.svg', data: '<svg/>' },
      { name: 'b.svg', data: '<svg id="b"/>' },
      { name: 'manifest.txt', data: 'ok' },
    ]);
    assert.ok(buf.includes(Buffer.from('a.svg')));
    assert.ok(buf.includes(Buffer.from('b.svg')));
    assert.ok(buf.includes(Buffer.from('manifest.txt')));
    assert.ok(buf.includes(Buffer.from('<svg id="b"/>')));
  });

  test('Buffer 输入与字符串输入均可', () => {
    const buf = buildZip([{ name: 'bin.dat', data: Buffer.from([1, 2, 3, 4]) }]);
    assert.ok(buf.includes(Buffer.from([1, 2, 3, 4])));
  });
});
