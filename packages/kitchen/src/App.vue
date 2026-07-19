<script setup>
import { onMounted } from 'vue';
import { useAuthStore } from './stores/auth.js';
import { SFX } from '@rustylake/shared/sfx';
import ToastHost from './components/ToastHost.vue';

const auth = useAuthStore();

onMounted(() => {
  // 启动时已由 router.beforeEach 触发 auth.boot()；这里仅做兜底
  if (!auth.checked) auth.boot();
  document.addEventListener('click', () => SFX.unlock(), { once: false });
});
</script>

<template>
  <main id="app-root" class="app">
    <RouterView v-slot="{ Component }">
      <Transition name="fade" mode="out-in">
        <component :is="Component" />
      </Transition>
    </RouterView>
  </main>
  <ToastHost />
</template>
