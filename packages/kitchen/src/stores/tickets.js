import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { api, ApiError } from '@rustylake/shared/api';
import { KITCHEN_COLUMNS, ORDER_STATUS } from '@rustylake/shared/constants';
import { SFX } from '@rustylake/shared/sfx';

/**
 * 后厨工单 store
 *   - 拉取活跃订单（pending/cooking/ready）
 *   - 按列分组
 *   - 流转状态
 *   - SSE 实时推送（替代 5s 轮询）；保留 30s 慢轮询作为兜底
 *   - 新单自动响铃
 */

const POLL_FALLBACK_MS = 30000; // SSE 失效时的兜底轮询
const SSE_URL = '/api/stream/kitchen';

export const useTicketsStore = defineStore('tickets', () => {
  const tickets = ref([]);
  const loading = ref(false);
  const error = ref('');
  const authExpired = ref(false); // 登录失效标志，由视图 watch 后跳登录
  const lastCount = ref(0); // 上一次的 pending 数，用于检测新单
  const live = ref(false); // SSE 是否在线
  const notifyEnabled = ref(loadNotifyPref());
  let timer = null;
  let evtSource = null;

  function loadNotifyPref() {
    try {
      return localStorage.getItem('rustylake.kitchen.notify') === '1';
    } catch {
      return false;
    }
  }

  function setNotifyEnabled(on) {
    notifyEnabled.value = !!on;
    try {
      localStorage.setItem('rustylake.kitchen.notify', on ? '1' : '0');
    } catch {
      /* ignore */
    }
  }

  /** 桌面通知：仅在标签页隐藏且用户已授权时弹出 */
  function notifyNewOrder(order) {
    if (!notifyEnabled.value) return;
    if (typeof document !== 'undefined' && !document.hidden) return;
    if (typeof Notification === 'undefined') return;
    if (Notification.permission !== 'granted') return;
    try {
      const room = order?.room || '—';
      const n = new Notification('锈湖旅馆 · 新订单', {
        body: `${room} 号房 · ${order?.id || ''} · ¥${order?.total ?? ''}`,
        tag: `order-${order?.id || Date.now()}`,
        silent: false,
      });
      // 部分浏览器需短生命周期，避免堆积
      setTimeout(() => n.close?.(), 8000);
    } catch {
      /* ignore */
    }
  }

  async function requestNotifyPermission() {
    if (typeof Notification === 'undefined') {
      setNotifyEnabled(false);
      return { ok: false, reason: 'unsupported' };
    }
    if (Notification.permission === 'granted') {
      setNotifyEnabled(true);
      return { ok: true, permission: 'granted' };
    }
    if (Notification.permission === 'denied') {
      setNotifyEnabled(false);
      return { ok: false, permission: 'denied' };
    }
    try {
      const perm = await Notification.requestPermission();
      const ok = perm === 'granted';
      setNotifyEnabled(ok);
      return { ok, permission: perm };
    } catch {
      setNotifyEnabled(false);
      return { ok: false, reason: 'error' };
    }
  }

  /** 按列分组 */
  const columns = computed(() => {
    const map = { pending: [], cooking: [], ready: [], served: [] };
    for (const t of tickets.value) {
      if (map[t.status]) map[t.status].push(t);
    }
    // 每列按创建时间升序（FIFO）
    for (const k of KITCHEN_COLUMNS) {
      map[k].sort((a, b) => a.createdAt - b.createdAt);
    }
    return map;
  });

  const pendingCount = computed(() => columns.value.pending.length);
  const activeCount = computed(
    () => columns.value.pending.length + columns.value.cooking.length + columns.value.ready.length,
  );

  async function refresh(silent = false) {
    if (!silent) loading.value = true;
    error.value = '';
    try {
      const list = await api.kitchen.tickets();
      applyList(list);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        // 登录失效：停止轮询/SSE，置位 authExpired，让视图跳登录页
        stopAll();
        authExpired.value = true;
      } else {
        error.value = e instanceof ApiError ? e.message : '加载失败';
      }
    } finally {
      loading.value = false;
    }
  }

  /** 同步 lastCount 为当前待接单数（状态推进后也要下调，避免漏响） */
  function syncPendingCount() {
    lastCount.value = tickets.value.filter((t) => t.status === ORDER_STATUS.PENDING).length;
  }

  /**
   * 把后端列表写入并检测新单响铃
   * 注意：lastCount 必须始终跟随真实 pending 数；若只增不减，
   * 接单后 pending 从 3→1 再来新单到 2 时会漏响铃。
   */
  function applyList(list) {
    const newPending = list.filter((t) => t.status === ORDER_STATUS.PENDING).length;
    const prev = lastCount.value;
    // prev===0 且列表非空：通常是首次加载，不响铃
    const grew = newPending > prev && prev > 0;
    tickets.value = list;
    lastCount.value = newPending;
    if (grew) {
      SFX.play('ring');
      // 兜底轮询路径：SSE 离线时才通知（在线时由 applySingle 精确通知）
      if (!live.value) {
        notifyNewOrder({ room: '新桌', id: '新订单', total: '' });
      }
    }
  }

  /**
   * 局部更新一张订单（来自 SSE 或本地 advance）
   * @param {{ isNew?: boolean }} opts  isNew=true 表示 order:new 事件
   */
  function applySingle(order, { isNew = false } = {}) {
    if (!order || !order.id) return;
    const idx = tickets.value.findIndex((t) => t.id === order.id);
    const known = idx >= 0;

    if (order.status === 'served' || order.status === 'cancelled') {
      if (known) tickets.value.splice(idx, 1);
      syncPendingCount();
      return;
    }

    if (known) {
      tickets.value[idx] = order;
    } else {
      tickets.value = [...tickets.value, order];
    }

    // 真正「新出现」的活跃单：响铃 + 通知
    // isNew 且已在列表：可能是重放，仅当仍是 pending 且本地之前不是 pending 时再响——简化为仅 !known
    if (!known) {
      SFX.play('ring');
      notifyNewOrder(order);
    } else if (isNew && order.status === ORDER_STATUS.PENDING) {
      // 极少见：new 事件但 id 已存在（本地 advance 竞态），不重复响铃
    }

    syncPendingCount();
  }

  async function advance(orderId, newStatus) {
    try {
      const updated = await api.kitchen.setStatus(orderId, newStatus);
      // SSE 通常会推送；这里也立即本地更新，避免 SSE 抖动时延迟
      applySingle(updated);
      SFX.play('stamp');
      return updated;
    } catch (e) {
      // 流转失败 → 刷新一次拿最新状态
      refresh(true);
      throw e;
    }
  }

  /* ---------- SSE ---------- */

  function openStream() {
    closeStream();
    if (typeof EventSource === 'undefined') return; // 老浏览器走轮询
    try {
      evtSource = new EventSource(SSE_URL);
    } catch {
      evtSource = null;
      return;
    }
    evtSource.onopen = () => {
      live.value = true;
    };
    const handle = (eventName, fn) => {
      if (!evtSource) return;
      evtSource.addEventListener(eventName, (e) => {
        try {
          fn(JSON.parse(e.data));
        } catch {
          /* ignore malformed frame */
        }
      });
    };
    handle('order:new', (order) => applySingle(order, { isNew: true }));
    handle('order:update', (order) => applySingle(order));
    handle('tickets:refresh', () => refresh(true));
    evtSource.onerror = () => {
      live.value = false;
      // EventSource 会自动重连；若仍在线下，兜底轮询会补上
      // 重新登录后（401）由 stopAll 清理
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

  function startPolling() {
    stopAll();
    // 重置 authExpired：重新登录后进入看板时不应残留旧标志
    authExpired.value = false;
    error.value = '';
    refresh();
    openStream();
    timer = setInterval(() => {
      // 页面隐藏时暂停兜底轮询，省请求、省电
      if (typeof document !== 'undefined' && document.hidden) return;
      // SSE 在线时不做兜底；掉线时 30s 兜底
      if (live.value) return;
      refresh(true);
    }, POLL_FALLBACK_MS);
  }

  function stopAll() {
    stopPolling();
    closeStream();
  }

  function stopPolling() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  /** 页面从隐藏切回可见时立即拉一次，避免等下一个轮询周期 */
  function onVisible() {
    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      refresh(true);
    }
  }

  return {
    tickets,
    loading,
    error,
    authExpired,
    live,
    notifyEnabled,
    columns,
    pendingCount,
    activeCount,
    refresh,
    advance,
    startPolling,
    stopAll,
    stopPolling,
    onVisible,
    setNotifyEnabled,
    requestNotifyPermission,
  };
});
