/**
 * 体验打磨静态校验：
 *   - 后厨 SSE 在线指示 + 桌面通知
 *   - 住客订单进度时间线
 *   - 后台筛选记忆 + 图标选择器键盘
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(__dirname, '..', '..', '..');

function read(rel) {
  const p = join(ROOT, rel);
  assert.ok(existsSync(p), `缺失 ${rel}`);
  return readFileSync(p, 'utf8');
}

describe('体验打磨 · 后厨实时与通知', () => {
  test('tickets store 含 live / notify / requestPermission', () => {
    const src = read('packages/kitchen/src/stores/tickets.js');
    assert.match(src, /notifyEnabled/);
    assert.match(src, /requestNotifyPermission/);
    assert.match(src, /Notification/);
    assert.match(src, /notifyNewOrder/);
    assert.match(src, /live/);
  });

  test('KitchenHeader 展示 live 灯与通知按钮', () => {
    const src = read('packages/kitchen/src/components/KitchenHeader.vue');
    assert.match(src, /kh-live/);
    assert.match(src, /toggle-notify|toggleNotify|@toggle-notify/);
    assert.match(src, /notifyEnabled/);
    assert.match(src, /live/);
  });

  test('Board/Stats 传入 live 与 notify', () => {
    const board = read('packages/kitchen/src/views/BoardView.vue');
    const stats = read('packages/kitchen/src/views/StatsView.vue');
    assert.match(board, /:live=/);
    assert.match(board, /notify-enabled|notifyEnabled/);
    assert.match(board, /onToggleNotify|toggle-notify/);
    assert.match(stats, /:live=/);
    assert.match(stats, /notify-enabled|notifyEnabled/);
  });
});

describe('体验打磨 · 住客订单时间线', () => {
  test('OrderTimeline 组件存在且含四步', () => {
    const src = read('packages/guest/src/components/OrderTimeline.vue');
    assert.match(src, /pending/);
    assert.match(src, /cooking/);
    assert.match(src, /ready/);
    assert.match(src, /served/);
    assert.match(src, /cancelled/);
    assert.match(src, /order-tl/);
  });

  test('Done / Orders 引用时间线', () => {
    const done = read('packages/guest/src/views/DoneView.vue');
    const orders = read('packages/guest/src/views/OrdersView.vue');
    assert.match(done, /OrderTimeline/);
    assert.match(orders, /OrderTimeline/);
  });

  test('app.css 含时间线样式', () => {
    const css = read('packages/guest/src/styles/app.css');
    assert.match(css, /\.order-tl\b/);
    assert.match(css, /\.order-tl__step\b/);
    assert.match(css, /is-current/);
  });
});

describe('体验打磨 · 后台筛选与键盘选图', () => {
  test('admin 筛选写入 sessionStorage', () => {
    const src = read('packages/server/public/admin/admin.js');
    assert.match(src, /sessionStorage/);
    assert.match(src, /saveDishFilters/);
    assert.match(src, /restoreDishFilters/);
    assert.match(src, /rustylake\.admin\.dishFilters/);
  });

  test('图标选择器支持方向键', () => {
    const src = read('packages/server/public/admin/admin.js');
    assert.match(src, /onIconPickerKeydown/);
    assert.match(src, /ArrowRight/);
    assert.match(src, /ArrowLeft/);
    assert.match(src, /ArrowDown/);
    assert.match(src, /ArrowUp/);
    assert.match(src, /moveIconSelection/);
  });
});
