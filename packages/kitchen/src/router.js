import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from './stores/auth.js';

const routes = [
  { path: '/', redirect: '/board' },
  { path: '/login', name: 'login', component: () => import('./views/LoginView.vue') },
  { path: '/board', name: 'board', component: () => import('./views/BoardView.vue'), meta: { requiresAuth: true } },
  { path: '/stats', name: 'stats', component: () => import('./views/StatsView.vue'), meta: { requiresAuth: true } },
  { path: '/:pathMatch(.*)*', redirect: '/board' },
];

const router = createRouter({
  history: createWebHistory('/kitchen/'),
  routes,
});

/**
 * 全局守卫：登录态校验
 *   - 受保护路由未登录 → 跳登录页（带 redirect）
 *   - 已登录访问 /login → 跳看板
 *
 * 注意：首次导航前 auth.boot() 可能尚未完成（async），
 *   故首次进入受保护路由时若 auth.checked=false，先等 boot。
 */
router.beforeEach(async (to) => {
  const auth = useAuthStore();
  if (!auth.checked) {
    await auth.boot();
  }
  if (to.meta.requiresAuth && !auth.authed) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }
  if (to.name === 'login' && auth.authed) {
    return { name: 'board' };
  }
  return true;
});

export default router;
