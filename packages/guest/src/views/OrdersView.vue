<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { useOrdersStore } from '../stores/orders.js';
import { ORDER_STATUS_META, money } from '@rustylake/shared/constants';
import { SFX } from '@rustylake/shared/sfx';
import AppNavbar from '../components/AppNavbar.vue';
import RlIcon from '../components/RlIcon.vue';
import OrderTimeline from '../components/OrderTimeline.vue';

const router = useRouter();
const orders = useOrdersStore();

const openId = ref(null);

function toggle(id) {
  if (openId.value === id) openId.value = null;
  else openId.value = id;
  SFX.play('flip');
}

function previewText(o) {
  const slice = o.items.slice(0, 3).map((it) => `${it.qty}× ${it.name}`).join('、');
  return o.items.length > 3 ? slice + ' …' : slice;
}

function formatTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString('zh-CN');
  } catch (e) {
    return '';
  }
}

function statusLabel(status) {
  return (ORDER_STATUS_META[status] || {}).label || status;
}

function clearHistory() {
  if (confirm('确定要抹去全部订单记录吗？此操作不可撤销。')) {
    orders.clearHistory();
    SFX.play('click');
  }
}

function goMenu() {
  SFX.play('click');
  router.push('/menu');
}

onMounted(() => {
  // 立刻拉状态；有 pending/cooking/ready 则 8s 轮询
  orders.startStatusPolling();
});

onUnmounted(() => {
  orders.stopStatusPolling();
});
</script>

<template>
  <section class="view">
    <AppNavbar />

    <div class="section-head">
      <h1 class="section-head__title">往 昔 来 信</h1>
      <div class="section-head__sub">Past Orders<template v-if="orders.history.length"> · 共 {{ orders.history.length }} 笔</template></div>
    </div>

    <div v-if="!orders.history.length" class="cart-empty">
      <div class="cart-empty__icon"><RlIcon name="plate" :size="72" /></div>
      <p class="cart-empty__text">
        您还没有任何订单。<br />
        每一笔消费，都会被旅馆记下。
      </p>
      <button class="btn" @click="goMenu">翻开菜单</button>
    </div>

    <template v-else>
      <div class="order-list">
        <article
          v-for="o in orders.history"
          :key="o.id"
          class="order-card"
          :class="{ 'is-toggle': o.items.length > 3, 'is-open': openId === o.id }"
          @click="o.items.length > 3 ? toggle(o.id) : null"
        >
          <div class="order-card__head">
            <span class="order-card__id">No. {{ o.id }}</span>
            <span class="order-card__time">{{ formatTime(o.createdAt) }}</span>
          </div>
          <div class="order-card__body">
            <div class="order-card__preview">{{ previewText(o) }}</div>
            <div class="order-card__meta">
              送达 {{ o.room || '—' }} 号房 · {{ o.items.length }} 道
              <span class="order-card__status">{{ statusLabel(o.status) }}</span>
            </div>
            <OrderTimeline
              v-if="o.status"
              class="order-card__timeline"
              :status="o.status"
              compact
              @click.stop
            />
            <span v-if="o.items.length > 3" class="order-card__expand">展开全部 {{ o.items.length }} 道</span>
          </div>
          <ul class="order-detail">
            <li v-for="(it, i) in o.items" :key="i" class="order-detail__row">
              <div class="order-detail__name">
                {{ it.qty }} × {{ it.name }}
                <div v-if="it.note" class="order-detail__note">↳ {{ it.note }}</div>
              </div>
              <div class="order-detail__sub">{{ money(it.subtotal) }}</div>
            </li>
          </ul>
          <div class="order-card__foot">
            <span class="order-card__amount">{{ money(o.total) }}</span>
          </div>
        </article>
      </div>
      <div style="text-align: center; margin-top: 24px">
        <button class="btn btn--ghost" @click="clearHistory">抹去全部记录</button>
      </div>
    </template>
  </section>
</template>
