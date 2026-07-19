import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router.js';
import './styles/app.css';
import { useCartStore } from './stores/cart.js';
import { registerSW } from '@rustylake/shared/pwa';

const app = createApp(App);
const pinia = createPinia();
app.use(pinia);
app.use(router);

// 启动前：若 URL 带 ?room=（扫码进入），把桌位号自动预填并标记为扫码来源
const url = new URL(window.location.href);
const roomFromQr = url.searchParams.get('room');
if (roomFromQr) {
  const cart = useCartStore(pinia);
  cart.setRoomFromQr(roomFromQr);
  // 清掉 URL 里的 room 参数，避免分享链接泄露桌位号（可选，保留也行）
  // 这里保留，方便用户刷新仍带桌位
}

app.mount('#app');

// PWA：生产环境注册 Service Worker（菜单可离线浏览、可加到主屏）
registerSW();
