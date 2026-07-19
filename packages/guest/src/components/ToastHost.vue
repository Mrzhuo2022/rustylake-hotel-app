<script setup>
import { useToastStore } from '../stores/toast.js';

const toast = useToastStore();
</script>

<template>
  <TransitionGroup tag="div" name="toast">
    <div
      v-for="t in toast.items"
      :key="t.id"
      class="toast is-show"
      :class="{ 'toast--error': t.type === 'error' }"
      @click="toast.dismiss(t.id)"
    >
      {{ t.msg }}
    </div>
  </TransitionGroup>
</template>
