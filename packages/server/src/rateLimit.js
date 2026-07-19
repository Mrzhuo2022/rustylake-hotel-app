/**
 * rateLimit.js —— 极简内存滑动窗口限流器
 *
 * 设计：按 key（如 IP）记录失败次数，连续失败按指数退避锁定。
 * 成功或锁定到期自动清零。纯内存，单进程适用。
 *
 * 用法：
 *   const limiter = createLoginLimiter();
 *   const { allowed, retryAfter } = limiter.check(ip);
 *   limiter.recordFailure(ip);
 *   limiter.recordSuccess(ip);
 *
 * 配置（默认值适合"口令登录防爆破"）：
 *   maxFailures —— 触发锁定的累计失败次数（默认 5）
 *   baseLockMs  —— 首次锁定时长（默认 5s）
 *   maxLockMs   —— 锁定时长上限（默认 60s）
 */

export function createLoginLimiter(options = {}) {
  const maxFailures = options.maxFailures ?? 5;
  const baseLockMs = options.baseLockMs ?? 5000;
  const maxLockMs = options.maxLockMs ?? 60000;
  const multiplier = options.multiplier ?? 2;

  /**
   * @type {Map<string, { failures: number, lockedUntil: number }>}
   * 内存态：重启即清空（MVP 够用；分布式部署换 Redis）
   */
  const state = new Map();

  function get(key) {
    let s = state.get(key);
    if (!s) {
      s = { failures: 0, lockedUntil: 0 };
      state.set(key, s);
    }
    return s;
  }

  /**
   * 检查是否允许尝试
   * @returns {{ allowed: boolean, retryAfter: number }}
   *   retryAfter 单位毫秒；allowed=false 时表示仍在锁定期
   */
  function check(key) {
    const s = get(key);
    const now = Date.now();
    if (s.lockedUntil && now < s.lockedUntil) {
      return { allowed: false, retryAfter: s.lockedUntil - now };
    }
    // 锁定已过期 → 重置锁定（但保留失败计数，下次失败会重新锁定）
    if (s.lockedUntil && now >= s.lockedUntil) {
      s.lockedUntil = 0;
    }
    return { allowed: true, retryAfter: 0 };
  }

  /** 记录一次失败；累计达阈值则锁定（指数退避） */
  function recordFailure(key) {
    const s = get(key);
    s.failures += 1;
    if (s.failures >= maxFailures) {
      // 第 1 次超阈值 → base；之后每次 multiplier 翻倍
      const overages = s.failures - maxFailures; // 0,1,2,...
      const lockMs = Math.min(baseLockMs * multiplier ** overages, maxLockMs);
      s.lockedUntil = Date.now() + lockMs;
    }
  }

  /** 记录成功；清空该 key 的所有状态 */
  function recordSuccess(key) {
    state.delete(key);
  }

  /** 测试/运维用：手动重置某个 key */
  function reset(key) {
    state.delete(key);
  }

  /** 测试/运维用：查看当前状态快照 */
  function inspect(key) {
    const s = state.get(key);
    return s ? { ...s } : null;
  }

  return { check, recordFailure, recordSuccess, reset, inspect };
}

/**
 * 固定时间窗口计数限流（适合下单 / 写接口防刷）
 *
 *   max       —— 窗口内最多允许次数（默认 20）
 *   windowMs  —— 窗口长度（默认 60s）
 *
 * 用法：
 *   const limiter = createFixedWindowLimiter({ max: 15, windowMs: 60_000 });
 *   const { allowed, retryAfter } = limiter.tryHit(ip);
 */
export function createFixedWindowLimiter(options = {}) {
  const max = options.max ?? 20;
  const windowMs = options.windowMs ?? 60_000;

  /** @type {Map<string, { windowStart: number, count: number }>} */
  const state = new Map();

  function tryHit(key) {
    const now = Date.now();
    let s = state.get(key);
    if (!s || now - s.windowStart >= windowMs) {
      s = { windowStart: now, count: 0 };
      state.set(key, s);
    }
    if (s.count >= max) {
      return { allowed: false, retryAfter: windowMs - (now - s.windowStart) };
    }
    s.count += 1;
    return { allowed: true, retryAfter: 0 };
  }

  function reset(key) {
    state.delete(key);
  }

  function inspect(key) {
    const s = state.get(key);
    return s ? { ...s } : null;
  }

  return { tryHit, reset, inspect, max, windowMs };
}
