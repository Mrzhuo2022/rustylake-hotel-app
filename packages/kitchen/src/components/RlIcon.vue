<script setup>
import { computed } from 'vue';
import { renderIcon } from '@rustylake/shared/icons';

const props = defineProps({
  name: { type: String, required: true },
  size: { type: Number, default: 64 },
  title: { type: String, default: '' },
  variant: { type: String, default: 'default' },
});

const html = computed(() =>
  renderIcon(props.name, props.size, props.title, { variant: props.variant }),
);
</script>

<template>
  <span class="rl-icon" v-html="html" />
</template>

<style scoped>
.rl-icon {
  display: inline-flex;
}
</style>
