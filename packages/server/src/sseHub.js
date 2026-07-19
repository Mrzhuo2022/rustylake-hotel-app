/**
 * sseHub.js —— Server-Sent Events 推送中心
 *
 * 设计：
 *   - 全局单例 Hub，按 channel 维护订阅者集合（每个 channel 一个 Set<res>）
 *   - 订阅 = Express Response 对象；断开时自动清理
 *   - 发布 = 给 channel 内每个连接写 SSE 帧（event/data/可选 id）
 *   - 心跳：每 25s 发注释行 ": ping"，防止中间代理 30s 超时断连
 *
 * 事件类型（kitchen channel）：
 *   - order:new        新订单进入看板
 *   - order:update     订单状态流转 / 被取消
 *   - tickets:refresh  兜底：让前端拉一次（结构变动如批量删除）
 * 事件类型（guest:<sessionId> channel）：
 *   - order:status     该会话下订单状态变化（含 lastOrder 刷新提示）
 */

const HEARTBEAT_MS = 25_000;

function createHub() {
  /** @type {Map<string, Set<import('express').Response>>} */
  const channels = new Map();

  function subs(channel) {
    let set = channels.get(channel);
    if (!set) {
      set = new Set();
      channels.set(channel, set);
    }
    return set;
  }

  function subscribe(channel, res) {
    subs(channel).add(res);
    res.on('close', () => {
      const set = channels.get(channel);
      if (set) {
        set.delete(res);
        if (set.size === 0) channels.delete(channel);
      }
    });
  }

  /**
   * @param {string} channel
   * @param {{ event?: string, data: any, id?: string }} payload
   * @returns {number} 实际送达的连接数
   */
  function publish(channel, payload) {
    const set = channels.get(channel);
    if (!set || set.size === 0) return 0;
    const body =
      (payload.event ? `event: ${payload.event}\n` : '') +
      (payload.id ? `id: ${payload.id}\n` : '') +
      `data: ${JSON.stringify(payload.data ?? null)}\n\n`;
    let delivered = 0;
    for (const res of set) {
      try {
        res.write(body);
        delivered += 1;
      } catch {
        // 写失败（连接已断），忽略；close 钩子会清理
      }
    }
    return delivered;
  }

  function count(channel) {
    return channels.get(channel)?.size || 0;
  }

  function inspect() {
    const out = {};
    for (const [k, set] of channels) out[k] = set.size;
    return out;
  }

  // 全局心跳
  const heartbeat = setInterval(() => {
    if (channels.size === 0) return;
    for (const set of channels.values()) {
      for (const res of set) {
        try {
          res.write(': ping\n\n');
        } catch {
          /* ignore */
        }
      }
    }
  }, HEARTBEAT_MS);
  heartbeat.unref?.();

  return { subscribe, publish, count, inspect };
}

/** 全局单例（重启即清空，单进程 MVP） */
export const hub = createHub();

/** SSE 响应头：禁缓冲、长连接、纯文本 */
export function initSseStream(res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // nginx 不缓冲
  });
  // 立即发一帧，让浏览器更快进入 onopen
  res.write(': connected\n\n');
}
