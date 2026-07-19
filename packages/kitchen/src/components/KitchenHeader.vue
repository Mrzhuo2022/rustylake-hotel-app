<script setup>
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth.js';
import { SFX } from '@rustylake/shared/sfx';
import RlIcon from './RlIcon.vue';

const props = defineProps({
  active: { type: String, default: '' }, // 'board' | 'stats'
  pendingCount: { type: Number, default: 0 },
  /** SSE 是否在线 */
  live: { type: Boolean, default: false },
  /** 桌面通知是否开启 */
  notifyEnabled: { type: Boolean, default: false },
});

const emit = defineEmits(['toggle-notify']);

const router = useRouter();
const auth = useAuthStore();

function go(name) {
  SFX.play('click');
  router.push({ name });
}

async function logout() {
  SFX.play('click');
  await auth.logout();
  router.push({ name: 'login' });
}

function onNotifyClick() {
  SFX.play('click');
  emit('toggle-notify');
}
</script>

<template>
  <nav class="kh-header">
    <div class="kh-header__brand">
      <RlIcon name="bell" :size="28" />
      <div>
        <div class="kh-header__title">锈湖旅馆 · 后厨</div>
        <div class="kh-header__sub">Kitchen · Order Board</div>
      </div>
      <span
        class="kh-live"
        :class="live ? 'is-live' : 'is-offline'"
        :title="live ? 'SSE 实时推送在线' : 'SSE 离线，使用 30s 兜底轮询'"
      >
        <span class="kh-live__dot" aria-hidden="true"></span>
        {{ live ? '实时' : '轮询' }}
      </span>
    </div>
    <div class="kh-header__nav">
      <button class="kh-tab" :class="{ 'is-active': active === 'board' }" @click="go('board')">
        接单看板
        <span v-if="pendingCount > 0" class="kh-tab__badge" :aria-label="`待接单 ${pendingCount}`">
          {{ pendingCount > 99 ? '99+' : pendingCount }}
        </span>
      </button>
      <button class="kh-tab" :class="{ 'is-active': active === 'stats' }" @click="go('stats')">
        营业统计
      </button>
      <button
        class="kh-notify"
        :class="{ 'is-on': notifyEnabled }"
        type="button"
        :title="notifyEnabled ? '桌面通知已开启（标签页隐藏时新单提醒）' : '开启桌面通知'"
        @click="onNotifyClick"
      >
        {{ notifyEnabled ? '通知开' : '通知' }}
      </button>
      <button class="kh-logout" @click="logout">退出</button>
    </div>
  </nav>
</template>
