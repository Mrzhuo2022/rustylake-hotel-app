import { createRouter, createWebHistory } from 'vue-router';

const routes = [
  { path: '/', name: 'splash', component: () => import('./views/SplashView.vue') },
  { path: '/menu', redirect: '/menu/signature' },
  { path: '/menu/:cat?', name: 'menu', component: () => import('./views/MenuView.vue') },
  { path: '/dish/:id', name: 'dish', component: () => import('./views/DishView.vue') },
  { path: '/cart', name: 'cart', component: () => import('./views/CartView.vue') },
  { path: '/done', name: 'done', component: () => import('./views/DoneView.vue') },
  { path: '/orders', name: 'orders', component: () => import('./views/OrdersView.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0, behavior: 'smooth' };
  },
});

export default router;
