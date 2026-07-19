import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api, ApiError } from '@rustylake/shared/api';
import { useToastStore } from './toast.js';
import { useMemoryStore } from './memory.js';
import { useCartStore } from './cart.js';

const ACTIVE_STATUSES = new Set(['pending', 'cooking', 'ready']);
const POLL_FALLBACK_MS = 30000; // SSE 离线时的兜底轮询
const SSE_URL = '/api/stream/orders';

/**
 * 订单 store —— 调用后端创建订单，并缓存最近订单到 localStorage
 * 实时：SSE 订阅本会话订单状态变化（替代 8s 轮询）；掉线时 30s 兜底轮询
 */
export const useOrdersStore = defineStore('orders', () => {
  const lastOrder = ref(loadLast());
  const history = ref(loadHistory());
  const submitting = ref(false);
  const refreshing = ref(false);
  const live = ref(false); // SSE 是否在线
  let pollTimer = null;
  let evtSource = null;

  function loadLast() {
    try {
      return JSON.parse(localStorage.getItem('rustylake.lastOrder.v2') || 'null');
    } catch (e) {
      return null;
    }
  }
  function loadHistory() {
    try {
      return JSON.parse(localStorage.getItem('rustylake.orders.v2') || '[]');
    } catch (e) {
      return [];
    }
  }
  function persistLast() {
    if (lastOrder.value) localStorage.setItem('rustylake.lastOrder.v2', JSON.stringify(lastOrder.value));
  }
  function persistHistory() {
    localStorage.setItem('rustylake.orders.v2', JSON.stringify(history.value));
  }

  function mergeServerOrder(local, remote) {
    if (!remote) return local;
    // 保留前端彩蛋字段（如记忆碎片）
    return { ...remote, shard: local?.shard || remote.shard };
  }

  function hasActiveOrders() {
    if (lastOrder.value && ACTIVE_STATUSES.has(lastOrder.value.status)) return true;
    return history.value.some((o) => ACTIVE_STATUSES.has(o.status));
  }

  /**
   * 下单：把当前餐盘提交到后端
   * 成功 → 清空餐盘、掉落记忆碎片、跳回执页
   * 失败 → toast 错误
   * @returns {Promise<object|null>} 创建的订单，或 null
   */
  async function checkout() {
    const cart = useCartStore();
    const toast = useToastStore();
    const memory = useMemoryStore();

    if (!cart.list.length) {
      toast.show('餐盘是空的', 'error');
      return null;
    }
    if (!cart.room.trim()) {
      toast.show('请填写送达房间号', 'error');
      return null;
    }

    submitting.value = true;
    try {
      const items = cart.list.map((it) => ({
        id: it.dish.id,
        qty: it.qty,
        note: cart.getNote(it.dish.id) || undefined,
      }));
      const order = await api.orders.create({ room: cart.room.trim(), items });

      // 掉落记忆碎片（前端彩蛋，独立于后端）
      const shard = memory.dropShard();
      order.shard = shard;

      // 缓存到本地
      lastOrder.value = order;
      history.value = [order, ...history.value].slice(0, 50);
      persistLast();
      persistHistory();

      // 清空餐盘（保留房间号方便下次）
      cart.clear();
      return order;
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : '下单失败，请稍后重试';
      toast.show(msg, 'error');
      return null;
    } finally {
      submitting.value = false;
    }
  }

  /** 刷新最近一单（状态会变） */
  async function refreshLast() {
    try {
      const remote = await api.orders.last();
      if (remote) {
        lastOrder.value = mergeServerOrder(lastOrder.value, remote);
        persistLast();
      }
      return lastOrder.value;
    } catch (e) {
      return lastOrder.value;
    }
  }

  /** 刷新历史（从后端） */
  async function refreshHistory() {
    refreshing.value = true;
    try {
      const list = await api.orders.history();
      // 若本地 lastOrder 有 shard 等彩蛋字段，尽量保留
      const lastId = lastOrder.value?.id;
      const lastShard = lastOrder.value?.shard;
      history.value = list;
      if (lastId) {
        const match = list.find((o) => o.id === lastId);
        if (match) {
          lastOrder.value = mergeServerOrder(lastOrder.value, match);
          if (lastShard) lastOrder.value.shard = lastShard;
          persistLast();
        }
      }
      persistHistory();
    } catch (e) {
      // 静默失败，保留本地缓存
    } finally {
      refreshing.value = false;
    }
  }

  /** 把后端推送/拉取的订单合并到本地状态，保留前端彩蛋字段 */
  function mergeOrder(order) {
    if (!order) return;
    const prev = history.value.find((o) => o.id === order.id);
    const localShard = prev?.shard ?? (lastOrder.value?.id === order.id ? lastOrder.value.shard : undefined);
    const merged = { ...order, shard: localShard ?? order.shard };
    if (prev) {
      history.value = history.value
        .map((o) => (o.id === order.id ? merged : o))
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 50);
    } else {
      // SSE 推来本会话新单 / 历史里没有时补进去
      history.value = [merged, ...history.value].slice(0, 50);
    }
    if (!lastOrder.value || lastOrder.value.id === order.id || order.createdAt >= (lastOrder.value.createdAt || 0)) {
      lastOrder.value = {
        ...merged,
        shard: lastOrder.value?.id === order.id ? lastOrder.value.shard ?? merged.shard : merged.shard,
      };
    }
    persistHistory();
    persistLast();
  }

  /** 进入回执/历史页：立刻拉一次；订阅 SSE；活跃单则兜底轮询 */
  function startStatusPolling() {
    stopStatusPolling();
    refreshHistory();
    openStream();
    pollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (live.value) return; // SSE 在线时不兜底
      if (!hasActiveOrders()) {
        stopStatusPolling();
        return;
      }
      refreshHistory();
    }, POLL_FALLBACK_MS);
  }

  /* ---------- SSE ---------- */

  function openStream() {
    closeStream();
    if (typeof EventSource === 'undefined') return;
    try {
      evtSource = new EventSource(SSE_URL);
    } catch {
      evtSource = null;
      return;
    }
    evtSource.onopen = () => {
      live.value = true;
    };
    evtSource.addEventListener('order:status', (e) => {
      try {
        const order = JSON.parse(e.data);
        mergeOrder(order);
      } catch {
        /* ignore malformed frame */
      }
    });
    evtSource.onerror = () => {
      live.value = false;
      // 浏览器会自动重连；兜底轮询（如有）会补上
    };
  }

  function closeStream() {
    if (evtSource) {
      try {
        evtSource.close();
      } catch {
        /* ignore */
      }
      evtSource = null;
    }
    live.value = false;
  }

  function stopStatusPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    closeStream();
  }

  function clearHistory() {
    history.value = [];
    persistHistory();
  }

  return {
    lastOrder,
    history,
    submitting,
    refreshing,
    live,
    checkout,
    refreshLast,
    refreshHistory,
    startStatusPolling,
    stopStatusPolling,
    clearHistory,
  };
});
