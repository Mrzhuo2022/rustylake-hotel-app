<script setup>
import { computed, ref, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useMenuStore } from '../stores/menu.js';
import { useCartStore } from '../stores/cart.js';
import { useToastStore } from '../stores/toast.js';
import { money } from '@rustylake/shared/constants';
import { SFX } from '@rustylake/shared/sfx';
import AppNavbar from '../components/AppNavbar.vue';
import RlIcon from '../components/RlIcon.vue';

const router = useRouter();
const route = useRoute();
const menu = useMenuStore();
const cart = useCartStore();
const toast = useToastStore();

const dishId = computed(() => route.params.id);
const dish = computed(() => menu.get(dishId.value));

const noteInput = ref('');

// 进入视图：确保菜单已加载，并同步备注输入框
watch(
  () => dish.value,
  (d) => {
    if (d) noteInput.value = cart.getNote(d.id);
  },
  { immediate: true },
);

async function ensure() {
  if (!menu.loaded) await menu.load();
}
ensure();

function back() {
  SFX.play('click');
  router.push('/menu/' + (dish.value ? dish.value.category : 'signature'));
}

function onNoteInput(e) {
  if (!dish.value) return;
  cart.setNote(dish.value.id, e.target.value);
  noteInput.value = e.target.value;
}

function addToCart() {
  if (!dish.value) return;
  cart.add(dish.value.id, 1);
  SFX.play('add');
  toast.show((dish.value.name || '已') + ' · 加入餐盘');
  setTimeout(() => router.push('/cart'), 350);
}
</script>

<template>
  <section class="view">
    <AppNavbar />
    <div class="detail">
      <button class="detail__back" @click="back">← 返回菜单</button>

      <template v-if="dish">
        <div class="detail__hero">
          <div class="detail__illust" aria-hidden="false">
            <div class="detail__illust-ring"></div>
            <div class="detail__icon">
              <RlIcon :name="dish.icon" :size="160" :title="dish.name" variant="illustration" />
            </div>
          </div>
          <h1 class="detail__name">{{ dish.name }}</h1>
          <span v-if="dish.tag" class="detail__tag">{{ dish.tag }}</span>
        </div>
        <p class="detail__desc">{{ dish.desc }}</p>

        <aside v-if="dish.story" class="story">
          <span class="story__label">Guest's Tale · 客人小传</span>
          {{ dish.story }}
        </aside>

        <div class="note-field">
          <label class="note-field__label" for="note">口味备注 · Special Instructions</label>
          <input
            id="note"
            class="note-field__input"
            type="text"
            :value="noteInput"
            placeholder="少盐 / 五分熟 / 不要香菜……"
            maxlength="40"
            @input="onNoteInput"
          />
        </div>

        <div class="detail__bar">
          <div class="detail__price">{{ money(dish.price) }}<small> /份</small></div>
          <button class="btn btn--primary" @click="addToCart">加入餐盘 +</button>
        </div>
      </template>

      <div v-else class="cart-empty">
        <div class="cart-empty__icon"><RlIcon name="door" :size="72" /></div>
        <p class="cart-empty__text">这道菜已不在菜单上……</p>
        <button class="btn" @click="router.push('/menu')">返回菜单</button>
      </div>
    </div>
  </section>
</template>
