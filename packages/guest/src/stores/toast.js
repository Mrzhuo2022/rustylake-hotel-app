import { defineStore } from 'pinia';
import { ref } from 'vue';

/**
 * Toast store —— 全局轻提示
 */
let _seq = 0;
export const useToastStore = defineStore('toast', () => {
  const items = ref([]); // [{ id, msg, type }]

  /**
   * @param {string} msg
   * @param {'info'|'error'|'success'} type
   */
  function show(msg, type = 'info') {
    const id = ++_seq;
    items.value.push({ id, msg, type });
    setTimeout(() => dismiss(id), 1800);
  }

  function dismiss(id) {
    items.value = items.value.filter((t) => t.id !== id);
  }

  return { items, show, dismiss };
});
