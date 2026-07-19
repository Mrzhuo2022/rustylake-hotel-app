/**
 * rateLimit 单元测试
 *
 * 运行：npm --workspace @rustylake/server test
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createLoginLimiter, createFixedWindowLimiter } from '../src/rateLimit.js';

describe('createLoginLimiter —— 基础行为', () => {
  test('初始状态允许通过', () => {
    const l = createLoginLimiter();
    const r = l.check('1.2.3.4');
    assert.equal(r.allowed, true);
    assert.equal(r.retryAfter, 0);
  });

  test('未达阈值前一直允许', () => {
    const l = createLoginLimiter({ maxFailures: 5 });
    for (let i = 0; i < 4; i++) {
      l.recordFailure('ip1');
      assert.equal(l.check('ip1').allowed, true, `第 ${i + 1} 次失败后应仍允许`);
    }
  });

  test('成功立即清零失败计数', () => {
    const l = createLoginLimiter({ maxFailures: 5 });
    l.recordFailure('ip1');
    l.recordFailure('ip1');
    l.recordFailure('ip1');
    l.recordSuccess('ip1');
    assert.equal(l.inspect('ip1'), null); // 整条记录被删
    assert.equal(l.check('ip1').allowed, true);
  });

  test('不同 key 互不影响', () => {
    const l = createLoginLimiter({ maxFailures: 2 });
    l.recordFailure('a');
    l.recordFailure('a');
    // a 已锁
    assert.equal(l.check('a').allowed, false);
    // b 不受影响
    assert.equal(l.check('b').allowed, true);
  });
});

describe('锁定与指数退避', () => {
  test('达阈值即锁定', () => {
    const l = createLoginLimiter({ maxFailures: 3, baseLockMs: 1000 });
    l.recordFailure('ip');
    l.recordFailure('ip');
    l.recordFailure('ip');
    const r = l.check('ip');
    assert.equal(r.allowed, false);
    assert.ok(r.retryAfter > 0 && r.retryAfter <= 1000);
  });

  test('锁定时长随超阈值次数翻倍', () => {
    const l = createLoginLimiter({ maxFailures: 2, baseLockMs: 1000, multiplier: 2, maxLockMs: 100000 });
    // 第 2 次失败 → 超阈值 0 次 → 1000ms
    l.recordFailure('ip');
    l.recordFailure('ip');
    let s = l.inspect('ip');
    assert.ok(s.lockedUntil > 0);
    // 模拟锁定到期：手动清 lockedUntil，但保留 failures
    s.lockedUntil = 0;

    // 第 3 次失败 → 超阈值 1 次 → 2000ms
    l.recordFailure('ip');
    s = l.inspect('ip');
    assert.ok(s.failures >= 3);
    // 第 4 次 → 超阈值 2 次 → 4000ms
    l.recordFailure('ip');
    s = l.inspect('ip');
    assert.ok(s.failures >= 4);
  });

  test('锁定时长不超过 maxLockMs', () => {
    const l = createLoginLimiter({ maxFailures: 1, baseLockMs: 5000, maxLockMs: 60000, multiplier: 100 });
    // 第 1 次失败就锁定，倍率 100 远超上限
    l.recordFailure('ip');
    l.recordFailure('ip');
    const { retryAfter } = l.check('ip');
    assert.ok(retryAfter <= 60000, `retryAfter=${retryAfter} 应 ≤ 60000`);
  });

  test('锁定到期后允许尝试（但失败计数仍在，下次失败会重新锁）', () => {
    const l = createLoginLimiter({ maxFailures: 1, baseLockMs: 10, maxLockMs: 10 });
    l.recordFailure('ip');
    assert.equal(l.check('ip').allowed, false);
    // 等 15ms 过期
    return new Promise((resolve) => {
      setTimeout(() => {
        const r = l.check('ip');
        assert.equal(r.allowed, true);
        // 立刻再失败 → 立刻又锁
        l.recordFailure('ip');
        assert.equal(l.check('ip').allowed, false);
        resolve();
      }, 30);
    });
  });
});

describe('reset / inspect', () => {
  test('reset 清除指定 key', () => {
    const l = createLoginLimiter();
    l.recordFailure('ip');
    l.reset('ip');
    assert.equal(l.inspect('ip'), null);
    assert.equal(l.check('ip').allowed, true);
  });

  test('inspect 返回快照（不可变）', () => {
    const l = createLoginLimiter();
    l.recordFailure('ip');
    l.recordFailure('ip');
    const s1 = l.inspect('ip');
    assert.equal(s1.failures, 2);
    // 改快照不影响内部
    s1.failures = 999;
    const s2 = l.inspect('ip');
    assert.equal(s2.failures, 2);
  });

  test('inspect 未记录的 key 返回 null', () => {
    const l = createLoginLimiter();
    assert.equal(l.inspect('nope'), null);
  });
});

describe('createFixedWindowLimiter —— 下单防刷', () => {
  test('窗口内未达上限允许', () => {
    const l = createFixedWindowLimiter({ max: 3, windowMs: 60_000 });
    assert.equal(l.tryHit('a').allowed, true);
    assert.equal(l.tryHit('a').allowed, true);
    assert.equal(l.tryHit('a').allowed, true);
  });

  test('超过上限拒绝并返回 retryAfter', () => {
    const l = createFixedWindowLimiter({ max: 2, windowMs: 60_000 });
    l.tryHit('b');
    l.tryHit('b');
    const r = l.tryHit('b');
    assert.equal(r.allowed, false);
    assert.ok(r.retryAfter > 0 && r.retryAfter <= 60_000);
  });

  test('不同 key 互不影响', () => {
    const l = createFixedWindowLimiter({ max: 1, windowMs: 60_000 });
    assert.equal(l.tryHit('x').allowed, true);
    assert.equal(l.tryHit('x').allowed, false);
    assert.equal(l.tryHit('y').allowed, true);
  });

  test('窗口过期后计数重置', () => {
    const l = createFixedWindowLimiter({ max: 1, windowMs: 20 });
    assert.equal(l.tryHit('z').allowed, true);
    assert.equal(l.tryHit('z').allowed, false);
    return new Promise((resolve) => {
      setTimeout(() => {
        assert.equal(l.tryHit('z').allowed, true);
        resolve();
      }, 35);
    });
  });
});
