<script setup>
import { onMounted, watch } from 'vue';
import { useStatsStore } from '../stores/stats.js';
import { useTicketsStore } from '../stores/tickets.js';
import { money } from '@rustylake/shared/constants';
import { SFX } from '@rustylake/shared/sfx';
import KitchenHeader from '../components/KitchenHeader.vue';

const stats = useStatsStore();
const tickets = useTicketsStore();

const ranges = [
  { key: 'today', label: '今日' },
  { key: 'week', label: '近 7 天' },
  { key: 'month', label: '近 30 天' },
];

onMounted(() => {
  stats.load('today');
});

function selectRange(r) {
  SFX.play('click');
  stats.load(r);
}

async function onToggleNotify() {
  SFX.play('click');
  if (tickets.notifyEnabled) {
    tickets.setNotifyEnabled(false);
    return;
  }
  const result = await tickets.requestNotifyPermission();
  if (!result.ok) {
    const msg =
      result.permission === 'denied'
        ? '浏览器已拒绝通知权限，请在站点设置中开启'
        : result.reason === 'unsupported'
          ? '当前浏览器不支持桌面通知'
          : '无法开启桌面通知';
    alert(msg);
  }
}

watch(
  () => stats.data,
  () => {},
);
</script>

<template>
  <section class="view stats-view">
    <KitchenHeader
      active="stats"
      :pending-count="tickets.pendingCount"
      :live="tickets.live"
      :notify-enabled="tickets.notifyEnabled"
      @toggle-notify="onToggleNotify"
    />

    <div class="stats-ranges">
      <button
        v-for="r in ranges"
        :key="r.key"
        class="tab"
        :class="{ 'is-active': stats.range === r.key }"
        @click="selectRange(r.key)"
      >
        {{ r.label }}
      </button>
    </div>

    <div v-if="stats.loading && !stats.data" class="menu-empty">正在汇总……</div>
    <div v-else-if="stats.error" class="menu-empty">{{ stats.error }}</div>

    <template v-else-if="stats.data">
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-card__label">订单总数</div>
          <div class="stat-card__value">{{ stats.data.orderCount }}</div>
          <div class="stat-card__sub">其中已送达 {{ stats.data.servedCount }} · 已取消 {{ stats.data.cancelledCount }}</div>
        </div>
        <div class="stat-card stat-card--accent">
          <div class="stat-card__label">营业额</div>
          <div class="stat-card__value">{{ money(stats.data.revenue) }}</div>
          <div class="stat-card__sub">不含已取消订单</div>
        </div>
        <div class="stat-card">
          <div class="stat-card__label">客单价</div>
          <div class="stat-card__value">{{ money(stats.data.avgTicket) }}</div>
          <div class="stat-card__sub">营业额 ÷ 订单数</div>
        </div>
      </div>

      <div class="stats-section">
        <h2 class="stats-section__title">热销菜 Top 10</h2>
        <div v-if="!stats.data.topDishes?.length" class="menu-empty" style="padding: 24px">尚无数据</div>
        <ol v-else class="top-list">
          <li v-for="(d, i) in stats.data.topDishes" :key="i" class="top-list__row">
            <span class="top-list__rank">{{ i + 1 }}</span>
            <span class="top-list__name">{{ d.name }}</span>
            <span class="top-list__qty">{{ d.qty }} 份</span>
            <span class="top-list__rev">{{ money(d.revenue) }}</span>
          </li>
        </ol>
      </div>
    </template>
  </section>
</template>
