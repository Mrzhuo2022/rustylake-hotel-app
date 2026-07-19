<script setup>
import { computed } from 'vue';
import { ORDER_STATUS_META } from '@rustylake/shared/constants';

const props = defineProps({
  status: { type: String, default: 'pending' },
  compact: { type: Boolean, default: false },
});

const STEPS = [
  { key: 'pending', label: '待接单' },
  { key: 'cooking', label: '烹饪中' },
  { key: 'ready', label: '出餐待送' },
  { key: 'served', label: '已送达' },
];

const cancelled = computed(() => props.status === 'cancelled');

const activeIndex = computed(() => {
  if (cancelled.value) return -1;
  const i = STEPS.findIndex((s) => s.key === props.status);
  return i >= 0 ? i : 0;
});

function stepClass(i) {
  if (cancelled.value) return 'is-muted';
  if (i < activeIndex.value) return 'is-done';
  if (i === activeIndex.value) return 'is-current';
  return 'is-todo';
}

const statusLabel = computed(() => (ORDER_STATUS_META[props.status] || {}).label || props.status);
</script>

<template>
  <div class="order-tl" :class="{ 'is-compact': compact, 'is-cancelled': cancelled }">
    <div v-if="cancelled" class="order-tl__cancelled">
      已取消 · 本单不再流转
    </div>
    <ol class="order-tl__steps" aria-label="订单进度">
      <li
        v-for="(step, i) in STEPS"
        :key="step.key"
        class="order-tl__step"
        :class="stepClass(i)"
      >
        <span class="order-tl__dot" aria-hidden="true"></span>
        <span class="order-tl__label">{{ step.label }}</span>
      </li>
    </ol>
    <p v-if="!compact && !cancelled" class="order-tl__hint">
      当前：<strong>{{ statusLabel }}</strong>
    </p>
  </div>
</template>
