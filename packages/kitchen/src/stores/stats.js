import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api, ApiError } from '@rustylake/shared/api';

/**
 * 营业统计 store
 */
export const useStatsStore = defineStore('stats', () => {
  const data = ref(null);
  const range = ref('today');
  const loading = ref(false);
  const error = ref('');

  async function load(r = 'today') {
    range.value = r;
    loading.value = true;
    error.value = '';
    try {
      data.value = await api.kitchen.stats(r);
    } catch (e) {
      error.value = e instanceof ApiError ? e.message : '加载统计失败';
    } finally {
      loading.value = false;
    }
  }

  return { data, range, loading, error, load };
});
