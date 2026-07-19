/**
 * sseHub 单元测试
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { hub, initSseStream } from '../src/sseHub.js';

/** 构造一个最小 Response mock：记录写入 + 模拟 close 事件 */
function mockRes() {
  const ee = new EventEmitter();
  const written = [];
  const res = {
    write: (chunk) => {
      written.push(String(chunk));
      return true;
    },
    end: () => {},
    on: (ev, fn) => ee.on(ev, fn),
    emit: (ev, ...args) => ee.emit(ev, ...args),
    _written: written,
    _text: () => written.join(''),
  };
  return res;
}

describe('sseHub —— 订阅与发布', () => {
  test('同一 channel 多订阅者都能收到', () => {
    const a = mockRes();
    const b = mockRes();
    hub.subscribe('test-1', a);
    hub.subscribe('test-1', b);

    const n = hub.publish('test-1', { event: 'order:new', data: { id: 'RL1' } });
    assert.equal(n, 2);

    assert.ok(a._text().includes('event: order:new'));
    assert.ok(a._text().includes('"id":"RL1"'));
    assert.ok(b._text().includes('event: order:new'));

    a.emit('close');
    b.emit('close');
  });

  test('无订阅者时 publish 返回 0', () => {
    const n = hub.publish('empty-channel', { data: { x: 1 } });
    assert.equal(n, 0);
  });

  test('不同 channel 互不影响', () => {
    const a = mockRes();
    const b = mockRes();
    hub.subscribe('test-a', a);
    hub.subscribe('test-b', b);

    hub.publish('test-a', { data: { tag: 'A' } });
    assert.ok(a._text().includes('"tag":"A"'));
    assert.equal(b._text().length, 0);

    a.emit('close');
    b.emit('close');
  });

  test('close 后从订阅集合移除（再发不送达）', () => {
    const a = mockRes();
    hub.subscribe('test-close', a);
    a.emit('close');
    const n = hub.publish('test-close', { data: { z: 1 } });
    assert.equal(n, 0);
  });

  test('count / inspect 反映当前订阅', () => {
    const a = mockRes();
    const b = mockRes();
    hub.subscribe('test-count', a);
    hub.subscribe('test-count', b);
    assert.equal(hub.count('test-count'), 2);
    assert.ok(hub.inspect()['test-count'] >= 2);
    a.emit('close');
    b.emit('close');
    assert.equal(hub.count('test-count'), 0);
  });

  test('payload 带 event / id 时帧格式正确', () => {
    const a = mockRes();
    hub.subscribe('test-frame', a);
    hub.publish('test-frame', { event: 'order:update', id: '5', data: { ok: true } });
    const text = a._text();
    assert.match(text, /event: order:update\n/);
    assert.match(text, /id: 5\n/);
    assert.match(text, /data: \{"ok":true\}\n\n/);
    a.emit('close');
  });

  test('initSseStream 写入 SSE 头并立即发一帧', () => {
    const headers = {};
    let headerCalled = false;
    const written = [];
    const res = {
      writeHead: (code, h) => {
        headerCalled = true;
        assert.equal(code, 200);
        Object.assign(headers, h);
      },
      write: (chunk) => {
        written.push(String(chunk));
        return true;
      },
    };
    initSseStream(res);
    assert.ok(headerCalled);
    assert.equal(headers['Content-Type'], 'text/event-stream; charset=utf-8');
    assert.equal(headers['Cache-Control'], 'no-cache, no-transform');
    assert.ok(written.join('').includes(': connected'));
  });
});
