<script setup>
import { onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { SFX } from '@rustylake/shared/sfx';
import { useMenuStore } from '../stores/menu.js';
import { useUnlockStore } from '../stores/unlock.js';
import RlIcon from '../components/RlIcon.vue';

const router = useRouter();
const menu = useMenuStore();
const unlock = useUnlockStore();

onMounted(() => {
  // 进入即预拉菜单
  menu.load(unlock.unlocked);
});

function enter() {
  SFX.play('enter');
  router.push('/menu/signature');
}
</script>

<template>
  <section class="view splash">
    <div class="splash__candle" aria-hidden="true">
      <div class="splash__glow" />
      <RlIcon name="candle" :size="96" />
    </div>
    <div class="splash__subtitle">Rusty Lake Hotel</div>
    <h1 class="splash__title">锈湖旅馆<br />餐&nbsp;厅</h1>
    <div class="splash__divider"><span>est. 1932</span></div>
    <p class="splash__tagline">
      烛光摇曳，刀叉轻响。<br />
      请落座，今夜的菜单，由您亲手翻开。
    </p>
    <button class="splash__enter" @click="enter">进入餐厅 / Enter</button>
    <p class="splash__warn">本餐厅保留对菜单与住客的一切解释权</p>
  </section>
</template>
