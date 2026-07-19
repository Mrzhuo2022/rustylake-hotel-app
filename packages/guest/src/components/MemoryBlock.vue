<script setup>
import { computed } from 'vue';
import { useMemoryStore } from '../stores/memory.js';
import { MEMORY_SHARDS, MEMORY_FULL, esc } from '@rustylake/shared/constants';

const props = defineProps({
  newShard: { type: String, default: '' },
});

const memory = useMemoryStore();
const shards = MEMORY_SHARDS;
const complete = computed(() => memory.complete);
</script>

<template>
  <div class="memory">
    <div class="memory__head">
      <span class="memory__label">A Memory Recovered · 记忆碎片</span>
      <span class="memory__count">{{ memory.count }} / {{ shards.length }}</span>
    </div>
    <p v-if="props.newShard" class="memory__new">「{{ props.newShard }}」</p>
    <div class="memory__grid">
      <span
        v-for="(s, i) in shards"
        :key="i"
        class="memory__cube"
        :class="{ 'is-on': memory.has(s) }"
        :title="memory.has(s) ? s : '未收集'"
      />
    </div>
    <p v-if="complete" class="memory__full">{{ MEMORY_FULL }}</p>
    <p v-else class="memory__hint">集齐全部记忆，将拼出完整的过去。</p>
  </div>
</template>
