<script setup>
import { computed, onMounted, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useMenuStore } from '../stores/menu.js';
import { useUnlockStore } from '../stores/unlock.js';
import { useCartStore } from '../stores/cart.js';
import { useToastStore } from '../stores/toast.js';
import { money } from '@rustylake/shared/constants';
import { SFX } from '@rustylake/shared/sfx';
import AppNavbar from '../components/AppNavbar.vue';
import RlIcon from '../components/RlIcon.vue';

const router = useRouter();
const route = useRoute();
const menu = useMenuStore();
const unlock = useUnlockStore();
const cart = useCartStore();
const toast = useToastStore();

const currentCat = computed(() => route.params.cat || 'signature');

/** 当前可见的分类（服务端顺序为准；解锁前隐藏 secret 分类） */
const visibleCats = computed(() => menu.categories.filter((c) => !c.secret || unlock.unlocked));

/** 当前分类元信息；若未解锁却访问 owl，回退到 signature */
const catMeta = computed(() => {
  const m = visibleCats.value.find((c) => c.key === currentCat.value);
  return m || visibleCats.value[0];
});

/** 当前分类下的菜品 */
const dishes = computed(() => {
  const key = catMeta.value?.key || 'signature';
  return menu.byCategory(key);
});

function selectCat(key) {
  SFX.play('flip');
  router.push('/menu/' + key);
}

function add(dish, ev) {
  ev.stopPropagation();
  cart.add(dish.id, 1);
  SFX.play('add');
  toast.show((dish.name || '已') + ' · 加入餐盘');
}

function openDish(dish) {
  SFX.play('click');
  router.push('/dish/' + dish.id);
}

onMounted(async () => {
  if (!menu.loaded) await menu.load(unlock.unlocked);
});

// 解锁态变化 → 重新拉取（含隐藏菜）
watch(
  () => unlock.unlocked,
  (v) => menu.load(v),
);

// 访问 secret 分类却未解锁 → 跳回 signature
watch(
  [currentCat, () => menu.categories],
  ([c]) => {
    const meta = menu.categories.find((x) => x.key === c);
    if (meta?.secret && !unlock.unlocked) router.replace('/menu/signature');
  },
  { immediate: true },
);
</script>

<template>
  <section class="view">
    <AppNavbar />

    <div v-if="catMeta && catMeta.secret" class="owl-banner">
      <RlIcon name="owl" :size="48" />
      <div>
        <div class="owl-banner__title">猫头鹰先生的私藏</div>
        <div class="owl-banner__sub">仅受邀者可见。点选后果自负。</div>
      </div>
    </div>

    <div class="tabs" role="tablist">
      <button
        v-for="c in visibleCats"
        :key="c.key"
        class="tab"
        :class="{ 'is-active': c.key === catMeta?.key, 'tab--secret': c.secret }"
        @click="selectCat(c.key)"
      >
        {{ c.label }}<small>{{ c.subtitle }}</small>
      </button>
    </div>

    <div v-if="menu.loading && !menu.loaded" class="menu-empty">正在翻开菜单……</div>
    <div v-else-if="menu.error" class="menu-empty">{{ menu.error }}</div>
    <div v-else-if="!dishes.length" class="menu-empty">此分类暂无菜品。</div>
    <div v-else class="menu-grid">
      <article
        v-for="d in dishes"
        :key="d.id"
        class="dish-card"
        :class="{ 'is-signature': d.category === 'signature', 'is-secret': d.secret }"
        @click="openDish(d)"
      >
        <span class="dish-card__tag">{{ d.tag }}</span>
        <div class="dish-card__icon">
          <RlIcon :name="d.icon" :size="64" :title="d.name" variant="illustration" />
        </div>
        <h3 class="dish-card__name">{{ d.name }}</h3>
        <p class="dish-card__desc">{{ d.desc }}</p>
        <div class="dish-card__foot">
          <span class="dish-card__price">{{ money(d.price) }}<small> /份</small></span>
          <button class="dish-card__add" aria-label="加入餐盘" @click="add(d, $event)">+</button>
        </div>
      </article>
    </div>
  </section>
</template>
