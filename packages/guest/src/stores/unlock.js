import { defineStore } from 'pinia';
import { ref } from 'vue';
import { STORAGE_KEYS } from '@rustylake/shared/constants';

/**
 * 隐藏菜单解锁状态 + logo 连点计数
 * 解锁后：菜单 store 需要重新 load(includeSecret=true)
 */
export const useUnlockStore = defineStore('unlock', () => {
  const unlocked = ref(localStorage.getItem(STORAGE_KEYS.owlUnlocked) === 'yes');
  let logoClicks = 0;
  let logoTimer = null;

  function setUnlocked(on) {
    unlocked.value = !!on;
    try {
      localStorage.setItem(STORAGE_KEYS.owlUnlocked, on ? 'yes' : 'no');
    } catch (e) {}
  }

  /**
   * 处理一次 logo 点击；返回 'unlocked' | 'noop'
   * 调用方据此播放音效 / toast
   */
  function tapLogo() {
    if (unlocked.value) return 'noop';
    logoClicks++;
    clearTimeout(logoTimer);
    logoTimer = setTimeout(() => (logoClicks = 0), 1500);
    if (logoClicks >= 5) {
      logoClicks = 0;
      setUnlocked(true);
      return 'unlocked';
    }
    return 'noop';
  }

  return { unlocked, setUnlocked, tapLogo };
});
