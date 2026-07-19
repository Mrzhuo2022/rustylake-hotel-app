/**
 * sfx.js —— Web Audio 纯合成音效（ES module 版，迁移自 Phase 1）
 *
 * 原理：用 OscillatorNode + GainNode 包络合成短促音色，
 *   覆盖锈湖氛围所需的：咔哒/沙沙/叮/咚/盖章/翻页。
 *
 * 浏览器限制：AudioContext 必须由用户手势激活，
 *   故首次 click/touch 时才 resume()。
 *
 * 用法：
 *   import { SFX } from '@rustylake/shared/sfx';
 *   SFX.play('click');
 *   SFX.setEnabled(false);
 */

const KEY = 'rustylake.sfx.enabled';
let ctx = null;
let master = null;
let noiseBuffer = null;

function getCtx() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  } catch (e) {
    console.warn('[sfx] init failed', e);
    ctx = null;
  }
  return ctx;
}

/* 预生成一段白噪声 buffer，供"沙沙""盖章"等摩擦音复用 */
function getNoise() {
  if (noiseBuffer) return noiseBuffer;
  const c = getCtx();
  if (!c) return null;
  const len = Math.floor(c.sampleRate * 0.4);
  noiseBuffer = c.createBuffer(1, len, c.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

/* ---------- 基础合成：单音 + ADSR 包络 ---------- */
function tone(freq, dur, type, gainPeak, when) {
  const c = getCtx();
  if (!c) return;
  type = type || 'sine';
  gainPeak = gainPeak == null ? 0.3 : gainPeak;
  when = when || 0;
  const t0 = c.currentTime + when;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
  return osc;
}

/* 摩擦噪声：用于沙沙、盖章 */
function noise(dur, gainPeak, filterFreq, when) {
  const c = getCtx();
  const buf = getNoise();
  if (!c || !buf) return;
  gainPeak = gainPeak == null ? 0.2 : gainPeak;
  filterFreq = filterFreq || 2000;
  when = when || 0;
  const t0 = c.currentTime + when;
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  filter.Q.value = 0.8;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

/* ---------- 各场景音色定义 ---------- */
export const SCORES = {
  click: () => {
    tone(420, 0.06, 'square', 0.18);
    tone(280, 0.08, 'triangle', 0.12, 0.005);
  },
  hover: () => tone(880, 0.04, 'sine', 0.06),
  add: () => {
    tone(1320, 0.12, 'triangle', 0.22);
    tone(1760, 0.18, 'sine', 0.14, 0.02);
  },
  flip: () => noise(0.18, 0.14, 3200),
  tick: () => tone(660, 0.04, 'square', 0.1),
  stamp: () => {
    tone(110, 0.18, 'sine', 0.4);
    tone(82, 0.25, 'triangle', 0.3, 0.01);
    noise(0.12, 0.22, 800, 0.02);
  },
  enter: () => {
    tone(146, 0.4, 'sine', 0.3);
    tone(110, 0.5, 'triangle', 0.2, 0.03);
  },
  error: () => {
    tone(330, 0.1, 'sawtooth', 0.16);
    tone(247, 0.14, 'sawtooth', 0.16, 0.08);
  },
  unlock: () => {
    tone(220, 0.6, 'sine', 0.2);
    tone(277, 0.7, 'sine', 0.16, 0.05);
    tone(330, 0.8, 'sine', 0.14, 0.1);
    tone(440, 1.0, 'triangle', 0.1, 0.15);
  },
  /* 后厨新单提醒：铃声 */
  ring: () => {
    tone(1568, 0.18, 'triangle', 0.3);
    tone(2093, 0.22, 'sine', 0.22, 0.05);
    tone(1568, 0.18, 'triangle', 0.25, 0.25);
  },
};

export const SFX = {
  enabled:
    typeof localStorage !== 'undefined'
      ? (() => {
          try {
            return localStorage.getItem(KEY) !== 'off';
          } catch (e) {
            return true;
          }
        })()
      : true,

  setEnabled(on) {
    this.enabled = !!on;
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch (e) {}
  },

  /** 由用户手势激活 context（首次 click 时调用） */
  unlock() {
    const c = getCtx();
    if (c && c.state === 'suspended') c.resume();
  },

  /** 播放某个音效 */
  play(name) {
    if (!this.enabled) return;
    const c = getCtx();
    if (!c) return;
    if (c.state === 'suspended') c.resume();
    const fn = SCORES[name];
    if (fn) {
      try {
        fn();
      } catch (e) {
        /* 静默失败，音效不应阻塞交互 */
      }
    }
  },
};
