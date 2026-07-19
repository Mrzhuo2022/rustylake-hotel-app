<script setup>
import { ref } from 'vue';

// 后厨端简单的本地 toast（不引 guest 的 store）
const items = ref([]);
let _seq = 0;
function show(msg, type = 'info') {
  const id = ++_seq;
  items.value.push({ id, msg, type });
  setTimeout(() => {
    items.value = items.value.filter((t) => t.id !== id);
  }, 2200);
}

defineExpose({ show });
</script>

<template>
  <TransitionGroup tag="div" name="toast">
    <div
      v-for="t in items"
      :key="t.id"
      class="toast is-show"
      :class="{ 'toast--error': t.type === 'error', 'toast--success': t.type === 'success' }"
    >
      {{ t.msg }}
    </div>
  </TransitionGroup>
</template>
