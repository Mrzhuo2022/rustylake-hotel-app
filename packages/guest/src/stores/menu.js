import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { api, ApiError } from '@rustylake/shared/api';
import { CATEGORIES } from '@rustylake/shared/constants';

/**
 * 菜单 store —— 从后端拉取菜品/分类
 * 分类以服务端顺序为准；加载失败时回退到内置 CATEGORIES
 */
export const useMenuStore = defineStore('menu', () => {
  const dishes = ref([]);
  const categories = ref([...CATEGORIES]);
  const loading = ref(false);
  const error = ref('');
  const loaded = ref(false);

  /** 按 id 索引 */
  const index = computed(() => {
    const m = {};
    for (const d of dishes.value) m[d.id] = d;
    return m;
  });

  /** 拉取菜品；includeSecret 由 unlock store 控制 */
  async function load(includeSecret = false) {
    if (loading.value) return;
    loading.value = true;
    error.value = '';
    try {
      // 分类与菜品并行；任一失败都尽量降级
      const [cats, list] = await Promise.allSettled([
        api.menu.categories(),
        api.menu.list(includeSecret),
      ]);
      if (cats.status === 'fulfilled' && Array.isArray(cats.value) && cats.value.length) {
        categories.value = cats.value;
      }
      if (list.status === 'fulfilled') {
        dishes.value = list.value;
        loaded.value = true;
      } else {
        throw list.reason instanceof Error ? list.reason : new Error('加载菜品失败');
      }
    } catch (e) {
      error.value = e instanceof ApiError ? e.message : '加载菜单失败';
      console.warn('[menu] load failed', e);
    } finally {
      loading.value = false;
    }
  }

  /** 按分类分组 */
  function byCategory(cat) {
    return dishes.value.filter((d) => d.category === cat);
  }

  function get(id) {
    return index.value[id] || null;
  }

  return { dishes, categories, loading, error, loaded, index, load, byCategory, get };
});
