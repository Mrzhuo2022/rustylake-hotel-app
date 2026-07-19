<script setup>
import { ref, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useAuthStore } from '../stores/auth.js';
import { SFX } from '@rustylake/shared/sfx';
import RlIcon from '../components/RlIcon.vue';

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();

const passphrase = ref('');
const localError = ref('');

onMounted(() => {
  if (auth.authed) router.replace('/board');
});

async function submit() {
  SFX.play('click');
  localError.value = '';
  const ok = await auth.login(passphrase.value);
  if (ok) {
    SFX.play('unlock');
    const redirect = route.query.redirect || '/board';
    router.push(redirect);
  } else {
    SFX.play('error');
    localError.value = auth.error || '登录失败';
  }
}
</script>

<template>
  <section class="view login-view">
    <div class="login-card">
      <div class="login-card__icon"><RlIcon name="owl" :size="84" /></div>
      <h1 class="login-card__title">后 厨 通 道</h1>
      <div class="login-card__sub">Kitchen Access</div>
      <p class="login-card__hint">猫头鹰先生在此守候。<br />请出示您的口令，方可进入后厨。</p>

      <form class="login-form" @submit.prevent="submit">
        <input
          v-model="passphrase"
          class="login-form__input"
          type="password"
          placeholder="口令 / Passphrase"
          autocomplete="current-password"
          :autofocus="true"
        />
        <button class="btn btn--primary btn--block" type="submit" :disabled="auth.loading || !passphrase">
          {{ auth.loading ? '验证中…' : '进入后厨' }}
        </button>
        <p v-if="localError" class="login-form__error">{{ localError }}</p>
      </form>

      <p class="login-card__warn">未经许可者，请勿擅入。</p>
    </div>
  </section>
</template>
