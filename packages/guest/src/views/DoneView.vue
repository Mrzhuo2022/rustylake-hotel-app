<script setup>
import { computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { useOrdersStore } from '../stores/orders.js';
import { ORDER_STATUS_META, money } from '@rustylake/shared/constants';
import { SFX } from '@rustylake/shared/sfx';
import AppNavbar from '../components/AppNavbar.vue';
import MemoryBlock from '../components/MemoryBlock.vue';
import OrderTimeline from '../components/OrderTimeline.vue';

const router = useRouter();
const orders = useOrdersStore();

const order = computed(() => orders.lastOrder);
const statusLabel = computed(() => {
  const s = order.value?.status;
  return (ORDER_STATUS_META[s] || {}).label || s || '';
});

onMounted(() => {
  if (!orders.lastOrder) {
    router.replace('/menu');
    return;
  }
  // 拉后厨最新状态；有活跃单则短轮询
  orders.startStatusPolling();
});

onUnmounted(() => {
  orders.stopStatusPolling();
});

function goMenu() {
  SFX.play('click');
  router.push('/menu');
}
</script>

<template>
  <section v-if="order" class="view">
    <AppNavbar />
    <div class="receipt">
      <div class="receipt__head">
        <h1 class="receipt__title">订 单 确 认</h1>
        <div class="receipt__sub">Order Confirmed</div>
      </div>
      <div class="receipt__meta">
        <span>订单号 <strong>{{ order.id }}</strong></span>
        <span>送达 <strong>{{ order.room || '—' }} 号房</strong></span>
      </div>
      <div v-if="statusLabel" class="receipt__status">
        后厨状态 · <strong>{{ statusLabel }}</strong>
      </div>
      <OrderTimeline v-if="order.status" :status="order.status" />
      <ul class="receipt__list">
        <li v-for="(it, i) in order.items" :key="i">
          <span>
            {{ it.qty }} × {{ it.name }}
            <div v-if="it.note" class="receipt__note-line">↳ {{ it.note }}</div>
          </span>
          <span>{{ money(it.subtotal) }}</span>
        </li>
      </ul>
      <div class="receipt__total">
        <span class="receipt__total-label">合计</span>
        <span class="receipt__total-amount">{{ money(order.total) }}</span>
      </div>
      <p class="receipt__note">
        您的餐食即将由专人送达。<br />
        请在铃响后开门，并保持烛火不灭。
      </p>
      <MemoryBlock :new-shard="order.shard || ''" />
      <div class="stamp">
        <span class="stamp__main">CONFIRMED</span>
        <span class="stamp__sub">锈湖旅馆</span>
      </div>
    </div>
    <div style="text-align: center">
      <button class="btn" @click="goMenu">继续浏览菜单</button>
    </div>
  </section>
</template>
