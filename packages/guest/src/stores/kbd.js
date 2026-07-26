import { defineStore } from 'pinia';
import { useUnlockStore } from './unlock.js';
import { useMenuStore } from './menu.js';

/**
 * 键盘快捷键 store（迁移自 Phase 1）
 *   ESC  —— 返回上一级
 *   ←/→  —— 菜单页切换分类
 *
 * 注意：Pinia store 无法直接拿 router 实例（会触发 setup 时机问题），
 *   故把 router 作为参数注入：app 启动时调用 kbd.bindRouter(router)
 */
let _router = null;

export const useKbdStore = defineStore('kbd', () => {
  function bindRouter(router) {
    _router = router;
  }

  function go(path) {
    if (_router) _router.push(path);
    else if (typeof window !== 'undefined') window.location.assign(path);
  }

  function currentPath() {
    if (_router && _router.currentRoute) return _router.currentRoute.value.path;
    if (typeof window !== 'undefined') return window.location.pathname;
    return '';
  }

  function onKeydown(e) {
    if (typeof window === 'undefined') return;
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.key === 'Escape') {
      handleEscape();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      handleArrow(e.key);
    }
  }

  function handleEscape() {
    const path = currentPath().replace(/^\//, '');
    const parts = path.split('/').filter(Boolean);
    if (!parts.length) return;
    if (parts[0] === 'dish') {
      const menu = useMenuStore();
      const dish = menu.get(parts[1]);
      go('/menu/' + (dish ? dish.category : 'signature'));
    } else if (['cart', 'orders', 'done'].includes(parts[0])) {
      go('/menu');
    } else if (window.history.length > 1) {
      window.history.back();
    }
  }

  function handleArrow(key) {
    const path = currentPath().replace(/^\//, '');
    const parts = path.split('/').filter(Boolean);
    if (parts[0] !== 'menu') return;
    const unlock = useUnlockStore();
    const menu = useMenuStore();
    const cats = menu.categories.filter((c) => !c.secret || unlock.unlocked);
    if (!cats.length) return;
    const cur = cats.findIndex((c) => c.key === (parts[1] || 'signature'));
    const idx = cur < 0 ? 0 : cur;
    const next = key === 'ArrowRight' ? (idx + 1) % cats.length : (idx - 1 + cats.length) % cats.length;
    go('/menu/' + cats[next].key);
  }

  function onHashChange() {
    /* 占位，保持与 Phase 1 一致的接口 */
  }

  return { bindRouter, onKeydown, onHashChange };
});
