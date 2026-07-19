<script setup>
import { useRouter } from 'vue-router';
import { useCartStore } from '../stores/cart.js';
import { useUnlockStore } from '../stores/unlock.js';
import { useToastStore } from '../stores/toast.js';
import { SFX } from '@rustylake/shared/sfx';
import RlIcon from './RlIcon.vue';

const router = useRouter();
const cart = useCartStore();
const unlock = useUnlockStore();
const toast = useToastStore();

function go(path) {
  SFX.play('click');
  router.push(path);
}

function onBrandClick() {
  // 普通"返回菜单"行为 + 彩蛋：连点 5 次解锁
  const result = unlock.tapLogo();
  if (result === 'unlocked') {
    SFX.play('unlock');
    toast.show('猫头鹰先生的私藏，已为您敞开……');
    setTimeout(() => router.push('/menu/owl'), 600);
  } else {
    go('/menu/signature');
  }
}
</script>

<template>
  <nav class="navbar">
    <button class="navbar__brand" @click="onBrandClick">
      锈湖旅馆 · 餐厅<small>ROOM SERVICE</small>
    </button>
    <div class="navbar__right">
      <button class="nav-link" @click="go('/orders')" title="订单历史">往昔</button>
      <button class="cart-btn" @click="go('/cart')">
        <span class="cart-btn__icon"><RlIcon name="plate" :size="22" /></span>
        <span>餐盘</span>
        <span class="cart-btn__badge" :class="{ 'is-empty': !cart.count }">{{ cart.count }}</span>
      </button>
    </div>
  </nav>
</template>
