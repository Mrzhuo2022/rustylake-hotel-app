import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { useMenuStore } from './menu.js';
import { STORAGE_KEYS } from '@rustylake/shared/constants';

/**
 * 餐盘 store（localStorage 持久化，迁移自 Phase 1 storage.js）
 * 数据结构：items = { [dishId]: quantity }
 *
 * 注意：useMenuStore() 必须在 computed/setup 内调用（Pinia 要求），
 *   这里在 total/list 两个 computed 内部调用，自然懒求值。
 */
export const useCartStore = defineStore('cart', () => {
  const items = ref(loadCart());
  const room = ref(loadRoom());
  const notes = ref(loadNotes());
  /** room 来源标记：'qr' 表示扫码带入（字段锁定，不可手改），'' 表示手填 */
  const roomSource = ref(loadRoomSource());

  function loadRoomSource() {
    return localStorage.getItem('rustylake.roomSource.v1') || '';
  }
  function persistRoomSource() {
    localStorage.setItem('rustylake.roomSource.v1', roomSource.value);
  }

  function loadCart() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.cart) || '{}');
    } catch (e) {
      return {};
    }
  }
  function loadRoom() {
    return localStorage.getItem(STORAGE_KEYS.room) || '';
  }
  function loadNotes() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.notes) || '{}');
    } catch (e) {
      return {};
    }
  }

  function persist() {
    localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(items.value));
  }
  function persistRoom() {
    localStorage.setItem(STORAGE_KEYS.room, room.value);
  }
  function persistNotes() {
    localStorage.setItem(STORAGE_KEYS.notes, JSON.stringify(notes.value));
  }

  /** 总件数（角标） */
  const count = computed(() => {
    let n = 0;
    for (const k in items.value) n += items.value[k];
    return n;
  });

  /** 总金额（在 computed 内取 menu store，懒求值，避免访问顺序问题） */
  const total = computed(() => {
    const menu = useMenuStore();
    let sum = 0;
    for (const k in items.value) {
      const d = menu.get(k);
      if (d) sum += d.price * items.value[k];
    }
    return sum;
  });

  /** 展开成数组 [{ dish, qty, subtotal }] */
  const list = computed(() => {
    const menu = useMenuStore();
    const arr = [];
    for (const k in items.value) {
      const d = menu.get(k);
      if (d && items.value[k] > 0) {
        arr.push({ dish: d, qty: items.value[k], subtotal: d.price * items.value[k] });
      }
    }
    return arr;
  });

  function qty(id) {
    return items.value[id] || 0;
  }

  function add(id, n = 1) {
    items.value = { ...items.value, [id]: (items.value[id] || 0) + n };
    persist();
  }

  function set(id, n) {
    const next = { ...items.value };
    if (n <= 0) delete next[id];
    else next[id] = n;
    items.value = next;
    persist();
  }

  function remove(id) {
    const next = { ...items.value };
    delete next[id];
    items.value = next;
    persist();
  }

  function clear() {
    items.value = {};
    persist();
  }

  /**
   * 手动改房间号：只在非扫码锁定时允许
   * @returns {boolean} 是否成功（被锁定时返回 false）
   */
  function setRoom(r) {
    if (roomSource.value === 'qr') return false;
    room.value = r;
    persistRoom();
    return true;
  }

  /**
   * 从扫码 URL 带入房间号：锁定字段，不可手改
   * （重新扫别的码可覆盖；手动场景由 setRoomFromManual 解锁）
   */
  function setRoomFromQr(r) {
    const v = (r || '').trim();
    if (!v) return;
    room.value = v;
    roomSource.value = 'qr';
    persistRoom();
    persistRoomSource();
  }

  /** 主动切回手动模式（如点了"手动输入"按钮） */
  function unlockRoom() {
    roomSource.value = '';
    persistRoomSource();
  }

  function getNote(id) {
    return notes.value[id] || '';
  }
  function setNote(id, note) {
    const next = { ...notes.value };
    const v = (note || '').trim();
    if (v) next[id] = v;
    else delete next[id];
    notes.value = next;
    persistNotes();
  }

  /** 跨标签页同步 */
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEYS.cart) items.value = loadCart();
      if (e.key === STORAGE_KEYS.room) room.value = loadRoom();
      if (e.key === STORAGE_KEYS.notes) notes.value = loadNotes();
      if (e.key === 'rustylake.roomSource.v1') roomSource.value = loadRoomSource();
    });
  }

  return {
    items,
    room,
    roomSource,
    notes,
    count,
    total,
    list,
    qty,
    add,
    set,
    remove,
    clear,
    setRoom,
    setRoomFromQr,
    unlockRoom,
    getNote,
    setNote,
  };
});
