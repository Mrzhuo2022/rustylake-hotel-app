/**
 * 手绘 SVG 插画库测试
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  ICONS,
  ICON_KEYS,
  DISH_ICON_KEYS,
  isValidIcon,
  renderIcon,
} from '../../shared/src/icons.js';

describe('icons —— 手绘插画库', () => {
  test('ICON_KEYS 与 ICONS 一致且非空', () => {
    assert.ok(ICON_KEYS.length >= 26, `应至少 26 个图标，实际 ${ICON_KEYS.length}`);
    assert.deepEqual(ICON_KEYS, Object.keys(ICONS));
  });

  test('新增插画 key 存在', () => {
    for (const k of ['mushroom', 'soup', 'bread', 'cheese']) {
      assert.ok(isValidIcon(k), `应有 ${k}`);
      assert.ok(ICONS[k].includes('path') || ICONS[k].includes('ellipse'), `${k} 应有路径`);
    }
  });

  test('核心菜品图标仍在', () => {
    for (const k of ['deer', 'boar', 'owl', 'plate', 'bell', 'candle']) {
      assert.ok(isValidIcon(k));
    }
  });

  test('isValidIcon 拒未知 key', () => {
    assert.equal(isValidIcon('not-an-icon'), false);
    assert.equal(isValidIcon(''), false);
  });

  test('renderIcon 默认输出合法 SVG', () => {
    const svg = renderIcon('deer', 64, '鹿先生');
    assert.match(svg, /<svg/);
    assert.match(svg, /<\/svg>/);
    assert.match(svg, /viewBox="0 0 64 64"/);
    assert.match(svg, /<title>鹿先生<\/title>/);
    assert.match(svg, /width="64"/);
  });

  test('renderIcon illustration 带虚线框', () => {
    const svg = renderIcon('owl', 160, '猫头鹰', { variant: 'illustration' });
    assert.match(svg, /icon--illust/);
    assert.match(svg, /stroke-dasharray/);
  });

  test('未知 key 回退 plate', () => {
    const svg = renderIcon('__missing__', 32);
    assert.match(svg, /<svg/);
    // plate 的特征路径
    assert.ok(svg.includes('ellipse') || svg.includes('path'));
  });

  test('DISH_ICON_KEYS 不含纯 UI 图标', () => {
    assert.ok(!DISH_ICON_KEYS.includes('bell'));
    assert.ok(!DISH_ICON_KEYS.includes('candle'));
    assert.ok(!DISH_ICON_KEYS.includes('door'));
    assert.ok(DISH_ICON_KEYS.includes('deer'));
    assert.ok(DISH_ICON_KEYS.includes('mushroom'));
  });

  test('title 经 XML 转义', () => {
    const svg = renderIcon('plate', 32, 'A <B> & "C"');
    assert.match(svg, /&lt;B&gt;/);
    assert.match(svg, /&amp;/);
    assert.match(svg, /&quot;C&quot;/);
  });

  test('菜品插画含盘缘装饰（ellipse 底）', () => {
    // 扩展后的菜品图标应有盘缘 ellipse
    for (const k of ['deer', 'fish', 'steak', 'cocktail', 'mushroom']) {
      assert.ok(ICONS[k].includes('ellipse'), `${k} 应有盘缘 ellipse`);
    }
  });
});
