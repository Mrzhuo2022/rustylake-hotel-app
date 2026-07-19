<script setup>
import { onMounted, onUnmounted, computed, watch, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useTicketsStore } from '../stores/tickets.js';
import { useAuthStore } from '../stores/auth.js';
import { KITCHEN_COLUMNS, ORDER_STATUS_META, money } from '@rustylake/shared/constants';
import { SFX } from '@rustylake/shared/sfx';
import KitchenHeader from '../components/KitchenHeader.vue';
import RlIcon from '../components/RlIcon.vue';

const router = useRouter();
const tickets = useTicketsStore();
const auth = useAuthStore();

const BASE_TITLE = '锈湖旅馆 · 后厨';
const columnMeta = {
  pending: { label: '待接单', icon: 'bell' },
  cooking: { label: '烹饪中', icon: 'plate' },
  ready: { label: '出餐待送', icon: 'candle' },
  served: { label: '今日已送达', icon: 'door' },
};

/** 每列"推进"按钮的目标状态 */
const nextStatus = {
  pending: 'cooking',
  cooking: 'ready',
  ready: 'served',
};

/** 取消确认弹层 */
const cancelTarget = ref(null);
const cancelBusy = ref(false);

/** 小票打印预览 */
const printTarget = ref(null);

onMounted(() => {
  tickets.startPolling();
  document.addEventListener('visibilitychange', onVis);
  updateDocTitle();
});
onUnmounted(() => {
  tickets.stopAll();
  document.removeEventListener('visibilitychange', onVis);
  document.title = BASE_TITLE;
});

function onVis() {
  if (document.visibilityState === 'visible') {
    tickets.onVisible();
  }
}

// 登录失效 → 跳登录页（cookie 过期或被清）
watch(
  () => tickets.authExpired,
  (expired) => {
    if (expired) {
      auth.authed = false;
      router.replace({ name: 'login' });
    }
  },
);

// 标题栏角标：待接单数
watch(
  () => tickets.pendingCount,
  () => updateDocTitle(),
  { immediate: true },
);

function updateDocTitle() {
  const n = tickets.pendingCount;
  document.title = n > 0 ? `(${n}) ${BASE_TITLE}` : BASE_TITLE;
}

async function onToggleNotify() {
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

function formatTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatFullTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString('zh-CN');
  } catch {
    return '';
  }
}

function waitedMin(ts) {
  if (!ts) return 0;
  return Math.max(0, Math.floor((Date.now() - ts) / 60000));
}

function nextLabel(status) {
  const next = nextStatus[status];
  return next ? (ORDER_STATUS_META[next] || {}).label || next : '';
}

async function advance(order) {
  const next = nextStatus[order.status];
  if (!next) return;
  SFX.play('click');
  try {
    await tickets.advance(order.id, next);
  } catch {
    /* advance 内部已 refresh */
  }
}

function askCancel(order) {
  SFX.play('click');
  cancelTarget.value = order;
}

function closeCancel() {
  if (cancelBusy.value) return;
  cancelTarget.value = null;
}

async function confirmCancel() {
  const order = cancelTarget.value;
  if (!order) return;
  cancelBusy.value = true;
  try {
    await tickets.advance(order.id, 'cancelled');
    SFX.play('stamp');
    cancelTarget.value = null;
  } catch {
    /* store 已 refresh */
  } finally {
    cancelBusy.value = false;
  }
}

function openPrint(order) {
  SFX.play('click');
  printTarget.value = order;
}

function closePrint() {
  printTarget.value = null;
}

function doPrint() {
  SFX.play('click');
  // 等下一帧确保对话框内容渲染完成
  requestAnimationFrame(() => window.print());
}
</script>

<template>
  <section class="view">
    <KitchenHeader
      active="board"
      :pending-count="tickets.pendingCount"
      :live="tickets.live"
      :notify-enabled="tickets.notifyEnabled"
      @toggle-notify="onToggleNotify"
    />

    <div v-if="tickets.loading && !tickets.tickets.length" class="board-empty-state">
      正在翻阅今日订单…
    </div>
    <div v-else-if="tickets.error" class="board-error">
      {{ tickets.error }}
      <button class="btn" style="margin-top: 12px" @click="tickets.refresh()">重试</button>
    </div>

    <div v-else class="board">
      <div
        v-for="col in KITCHEN_COLUMNS"
        :key="col"
        class="board__col"
        :data-status="col"
      >
        <div class="board__col-head">
          <RlIcon :name="columnMeta[col].icon" :size="20" />
          <span class="board__col-title">{{ columnMeta[col].label }}</span>
          <span class="board__col-count">{{ tickets.columns[col].length }}</span>
        </div>
        <div class="board__col-body">
          <article
            v-for="o in tickets.columns[col]"
            :key="o.id"
            class="ticket"
            :class="`ticket--${o.status}`"
          >
            <div class="ticket__head">
              <span class="ticket__id">{{ o.id }}</span>
              <span class="ticket__time">{{ formatTime(o.createdAt) }}</span>
            </div>
            <div class="ticket__room">
              <RlIcon name="door" :size="16" />
              <strong>{{ o.room }}</strong> 号房
              <span v-if="waitedMin(o.createdAt) >= 1" class="ticket__wait">
                已等 {{ waitedMin(o.createdAt) }} 分钟
              </span>
            </div>
            <ul class="ticket__items">
              <li v-for="(it, i) in o.items" :key="i">
                <span class="ticket__qty">{{ it.qty }}×</span>
                <span class="ticket__name">{{ it.name }}</span>
                <span v-if="it.note" class="ticket__note">↳ {{ it.note }}</span>
              </li>
            </ul>
            <div class="ticket__foot">
              <span class="ticket__total">{{ money(o.total) }}</span>
              <div class="ticket__actions">
                <button class="ticket__btn ticket__btn--print" title="打印小票" @click="openPrint(o)">
                  小票
                </button>
                <button
                  v-if="nextStatus[o.status]"
                  class="ticket__btn ticket__btn--primary"
                  @click="advance(o)"
                >
                  → {{ nextLabel(o.status) }}
                </button>
                <button
                  v-if="o.status !== 'served' && o.status !== 'cancelled'"
                  class="ticket__btn ticket__btn--ghost"
                  @click="askCancel(o)"
                >
                  取消
                </button>
              </div>
            </div>
          </article>
          <div v-if="!tickets.columns[col].length" class="board__empty">空</div>
        </div>
      </div>
    </div>

    <!-- 取消二次确认 -->
    <div
      v-if="cancelTarget"
      class="kh-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-title"
      @click.self="closeCancel"
    >
      <div class="kh-modal__panel">
        <h2 id="cancel-title" class="kh-modal__title">确认取消订单？</h2>
        <p class="kh-modal__copy">
          订单 <strong>{{ cancelTarget.id }}</strong>
          · {{ cancelTarget.room }} 号房
          · {{ money(cancelTarget.total) }}
        </p>
        <ul class="kh-modal__list">
          <li v-for="(it, i) in cancelTarget.items" :key="i">
            {{ it.qty }}× {{ it.name }}
          </li>
        </ul>
        <p class="kh-modal__warn">取消后无法恢复，请确认客人已知情。</p>
        <div class="kh-modal__actions">
          <button class="ticket__btn ticket__btn--print" type="button" :disabled="cancelBusy" @click="closeCancel">
            返回
          </button>
          <button class="ticket__btn ticket__btn--ghost" type="button" :disabled="cancelBusy" @click="confirmCancel">
            {{ cancelBusy ? '取消中…' : '确认取消' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 小票打印预览 -->
    <div
      v-if="printTarget"
      class="kh-modal kh-modal--print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-title"
      @click.self="closePrint"
    >
      <div class="kh-modal__panel kh-print-panel">
        <div class="kh-print-toolbar no-print">
          <h2 id="print-title" class="kh-modal__title">小票预览</h2>
          <div class="kh-modal__actions">
            <button class="ticket__btn ticket__btn--print" type="button" @click="closePrint">关闭</button>
            <button class="ticket__btn ticket__btn--primary" type="button" @click="doPrint">打印</button>
          </div>
        </div>

        <article class="receipt-ticket" :data-order-id="printTarget.id">
          <header class="receipt-ticket__head">
            <div class="receipt-ticket__brand">锈湖旅馆 · 餐厅</div>
            <div class="receipt-ticket__sub">Kitchen Ticket</div>
          </header>
          <div class="receipt-ticket__meta">
            <div><span>订单</span><strong>{{ printTarget.id }}</strong></div>
            <div><span>房间</span><strong>{{ printTarget.room }} 号房</strong></div>
            <div><span>时间</span><strong>{{ formatFullTime(printTarget.createdAt) }}</strong></div>
            <div>
              <span>状态</span>
              <strong>{{ (ORDER_STATUS_META[printTarget.status] || {}).label || printTarget.status }}</strong>
            </div>
          </div>
          <ul class="receipt-ticket__items">
            <li v-for="(it, i) in printTarget.items" :key="i">
              <div class="receipt-ticket__row">
                <span>{{ it.qty }} × {{ it.name }}</span>
                <span>{{ money(it.subtotal) }}</span>
              </div>
              <div v-if="it.note" class="receipt-ticket__note">↳ {{ it.note }}</div>
            </li>
          </ul>
          <div class="receipt-ticket__total">
            <span>合计</span>
            <strong>{{ money(printTarget.total) }}</strong>
          </div>
          <footer class="receipt-ticket__foot">
            请保持烛火不灭 · 锈湖旅馆
          </footer>
        </article>
      </div>
    </div>
  </section>
</template>
