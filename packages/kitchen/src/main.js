import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router.js';
import './styles/app.css';
import { registerSW } from '@rustylake/shared/pwa';

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount('#app');

// PWA：后厨可加到主屏；离线时仍能打开外壳（数据需在线）
registerSW();
