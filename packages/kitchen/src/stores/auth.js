import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api, ApiError } from '@rustylake/shared/api';

/**
 * 后厨认证 store
 *   - boot()         启动时检查 cookie 是否仍有效
 *   - login(pass)    提交口令
 *   - logout()       登出
 */
export const useAuthStore = defineStore('auth', () => {
  const authed = ref(false);
  const checked = ref(false);
  const loading = ref(false);
  const error = ref('');

  async function boot() {
    try {
      const r = await api.kitchen.check();
      authed.value = !!r.authed;
    } catch (e) {
      authed.value = false;
    } finally {
      checked.value = true;
    }
  }

  async function login(passphrase) {
    loading.value = true;
    error.value = '';
    try {
      await api.kitchen.login(passphrase);
      authed.value = true;
      return true;
    } catch (e) {
      error.value = e instanceof ApiError ? e.message : '登录失败';
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function logout() {
    try {
      await api.kitchen.logout();
    } catch (e) {
      /* 静默 */
    }
    authed.value = false;
  }

  return { authed, checked, loading, error, boot, login, logout };
});
