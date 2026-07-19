/**
 * 后厨交互打磨校验（静态源码测试）
 *
 * 覆盖：
 *   - 取消二次确认弹层
 *   - 文档标题待接单角标
 *   - 小票打印预览
 *   - Header badge
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(__dirname, '..', '..', '..');
const BOARD = join(ROOT, 'packages/kitchen/src/views/BoardView.vue');
const HEADER = join(ROOT, 'packages/kitchen/src/components/KitchenHeader.vue');
const CSS = join(ROOT, 'packages/kitchen/src/styles/app.css');

describe('后厨交互打磨', () => {
  test('源文件存在', () => {
    assert.ok(existsSync(BOARD));
    assert.ok(existsSync(HEADER));
    assert.ok(existsSync(CSS));
  });

  test('BoardView：取消二次确认', () => {
    const src = readFileSync(BOARD, 'utf8');
    assert.match(src, /cancelTarget/);
    assert.match(src, /confirmCancel/);
    assert.match(src, /askCancel/);
    assert.match(src, /确认取消订单/);
    assert.match(src, /取消后无法恢复/);
    // 取消按钮不再直接 advance 到 cancelled
    assert.match(src, /@click="askCancel\(o\)"/);
  });

  test('BoardView：文档标题角标', () => {
    const src = readFileSync(BOARD, 'utf8');
    assert.match(src, /updateDocTitle/);
    assert.match(src, /document\.title/);
    assert.match(src, /pendingCount/);
    assert.match(src, /\(\$\{n\}\) \$\{BASE_TITLE\}/);
  });

  test('BoardView：小票打印预览', () => {
    const src = readFileSync(BOARD, 'utf8');
    assert.match(src, /printTarget/);
    assert.match(src, /openPrint/);
    assert.match(src, /doPrint/);
    assert.match(src, /window\.print/);
    assert.match(src, /receipt-ticket/);
    assert.match(src, /小票预览/);
  });

  test('KitchenHeader：待接单 badge', () => {
    const src = readFileSync(HEADER, 'utf8');
    assert.match(src, /pendingCount/);
    assert.match(src, /kh-tab__badge/);
    assert.match(src, /待接单/);
  });

  test('CSS：弹层 + 小票 + 打印样式', () => {
    const css = readFileSync(CSS, 'utf8');
    assert.match(css, /\.kh-modal\b/);
    assert.match(css, /\.kh-tab__badge\b/);
    assert.match(css, /\.receipt-ticket\b/);
    assert.match(css, /@media print/);
    assert.match(css, /\.ticket__btn--print\b/);
  });

  test('BoardView class 对齐现有 board__col 体系', () => {
    const src = readFileSync(BOARD, 'utf8');
    assert.match(src, /board__col/);
    assert.match(src, /board__col-head/);
    assert.match(src, /ticket--\$\{o\.status\}/);
  });
});
