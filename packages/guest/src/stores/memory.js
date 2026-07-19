import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { MEMORY_SHARDS, MEMORY_FULL, STORAGE_KEYS } from '@rustylake/shared/constants';

/**
 * 记忆碎片 store（彩蛋，纯前端 localStorage）
 * 迁移自 Phase 1 storage.js 的 shards 逻辑
 */
export const useMemoryStore = defineStore('memory', () => {
  const owned = ref(load());

  function load() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.shards) || '[]');
    } catch (e) {
      return [];
    }
  }

  function persist() {
    localStorage.setItem(STORAGE_KEYS.shards, JSON.stringify(owned.value));
  }

  const count = computed(() => owned.value.length);
  const complete = computed(() => owned.value.length >= MEMORY_SHARDS.length && MEMORY_SHARDS.length > 0);

  /** 随机掉落一条未收集的碎片；返回掉落的碎片文本 */
  function dropShard() {
    const fresh = MEMORY_SHARDS.filter((s) => !owned.value.includes(s));
    const shard = fresh.length
      ? fresh[Math.floor(Math.random() * fresh.length)]
      : MEMORY_SHARDS[Math.floor(Math.random() * MEMORY_SHARDS.length)];
    if (!owned.value.includes(shard)) {
      owned.value = [...owned.value, shard];
      persist();
    }
    return shard;
  }

  function has(shard) {
    return owned.value.includes(shard);
  }

  return { owned, count, complete, dropShard, has };
});
