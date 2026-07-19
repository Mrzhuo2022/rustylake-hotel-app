<script setup>
import { onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { useKbdStore } from './stores/kbd.js';
import ToastHost from './components/ToastHost.vue';
import { SFX } from '@rustylake/shared/sfx';

const router = useRouter();
const kbd = useKbdStore();

onMounted(() => {
  // 让 kbd store 拿到 router 实例（避免它直接用 location.href 触发整页刷新）
  kbd.bindRouter(router);
  document.addEventListener('click', () => SFX.unlock(), { once: false });
  window.addEventListener('keydown', kbd.onKeydown);
  window.addEventListener('hashchange', kbd.onHashChange);
});

onUnmounted(() => {
  window.removeEventListener('keydown', kbd.onKeydown);
  window.removeEventListener('hashchange', kbd.onHashChange);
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
  <footer class="footer">
    <p>锈湖旅馆 · 客房点餐服务</p>
    <p class="footer-warn">请在烛火熄灭前完成您的选择。</p>
  </footer>
</template>
