<script setup>
import { onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useMenuStore } from '../stores/menu.js';
import { useCartStore } from '../stores/cart.js';
import { useOrdersStore } from '../stores/orders.js';
import { useUnlockStore } from '../stores/unlock.js';
import { money } from '@rustylake/shared/constants';
import { SFX } from '@rustylake/shared/sfx';
import AppNavbar from '../components/AppNavbar.vue';
import RlIcon from '../components/RlIcon.vue';

const router = useRouter();
const menu = useMenuStore();
const cart = useCartStore();
const orders = useOrdersStore();
const unlock = useUnlockStore();

onMounted(async () => {
  if (!menu.loaded) await menu.load(unlock.unlocked);
});

function dec(id) {
  cart.set(id, cart.qty(id) - 1);
  SFX.play('tick');
}
function inc(id) {
  cart.set(id, cart.qty(id) + 1);
  SFX.play('tick');
}

function onRoomInput(e) {
  // setRoom 在扫码锁定时返回 false（且 input readonly，正常不会触发；防御性处理）
  cart.setRoom(e.target.value);
}

function unlockRoom() {
  SFX.play('click');
  cart.unlockRoom();
}

function clearCart() {
  if (confirm('确定要清空餐盘吗？')) {
    cart.clear();
    SFX.play('click');
  }
}

async function checkout() {
  SFX.play('click');
  const order = await orders.checkout();
  if (order) {
    router.push('/done');
    setTimeout(() => SFX.play('stamp'), 400);
  }
}

function goMenu() {
  SFX.play('click');
  router.push('/menu');
}
</script>

<template>
  <section class="view">
    <AppNavbar />

    <div v-if="!cart.list.length" class="cart-empty">
      <div class="cart-empty__icon"><RlIcon name="plate" :size="72" /></div>
      <p class="cart-empty__text">
        餐盘空空。<br />
        今夜，您尚未选定任何滋味。
      </p>
      <button class="btn" @click="goMenu">翻阅菜单</button>
    </div>

    <template v-else>
      <div class="section-head">
        <h1 class="section-head__title">我 的 餐 盘</h1>
        <div class="section-head__sub">My Tray</div>
      </div>

      <ul class="cart-list">
        <li v-for="it in cart.list" :key="it.dish.id" class="cart-item">
          <div class="cart-item__icon"><RlIcon :name="it.dish.icon" :size="40" :title="it.dish.name" /></div>
          <div class="cart-item__info">
            <div class="cart-item__name">{{ it.dish.name }}</div>
            <div class="cart-item__unit">
              {{ money(it.dish.price) }} /份 · <span>小计 {{ money(it.subtotal) }}</span>
            </div>
            <div v-if="cart.getNote(it.dish.id)" class="cart-item__note">备注：{{ cart.getNote(it.dish.id) }}</div>
          </div>
          <div class="qty">
            <button :aria-label="`减少${it.dish.name}`" @click="dec(it.dish.id)">−</button>
            <span>{{ it.qty }}</span>
            <button :aria-label="`增加${it.dish.name}`" @click="inc(it.dish.id)">+</button>
          </div>
          <div class="cart-item__subtotal">{{ money(it.subtotal) }}</div>
        </li>
      </ul>

      <div class="room-field" :class="{ 'is-qr': cart.roomSource === 'qr' }">
        <label class="room-field__label" for="room">
          送达房间号 · Room Number
          <span v-if="cart.roomSource === 'qr'" class="room-field__qr-tag">扫码带入</span>
        </label>
        <input
          id="room"
          class="room-field__input"
          type="text"
          :value="cart.room"
          :placeholder="cart.roomSource === 'qr' ? '' : '例如：207'"
          :readonly="cart.roomSource === 'qr'"
          maxlength="16"
          @input="onRoomInput"
        />
        <button
          v-if="cart.roomSource === 'qr'"
          class="room-field__unlock"
          @click="unlockRoom"
          title="改为手动输入"
        >
          改为手动输入
        </button>
      </div>

      <div class="cart-total">
        <span class="cart-total__label">合计 · Total</span>
        <span class="cart-total__amount">{{ money(cart.total) }}</span>
      </div>

      <div class="cart-actions">
        <button class="btn btn--ghost" @click="clearCart">清空</button>
        <button class="btn btn--primary" :disabled="orders.submitting" @click="checkout" style="flex: 1">
          {{ orders.submitting ? '呼叫中…' : '呼叫送达 · Call Service' }}
        </button>
      </div>
    </template>
  </section>
</template>
