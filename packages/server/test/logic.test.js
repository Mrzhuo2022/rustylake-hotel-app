/**
 * 纯逻辑单元测试（node:test，无外部依赖）
 *
 * 覆盖 util.js 里不依赖 DB 的纯函数：
 *   canTransition, safeEqual, genOrderId, normalizeRoom, formatDish, formatOrder
 *
 * 运行：node --test packages/server/test/logic.test.js
 * 或：  npm --workspace @rustylake/server test
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransition,
  safeEqual,
  genOrderId,
  normalizeRoom,
  formatDish,
  formatOrder,
  startOfLocalDay,
  cookieBaseOptions,
  HttpError,
} from '../src/util.js';

/* 不依赖 DB 的导入：util.js 顶层只 import db.js 的 getDb，但不立即调用。
 * 为避免任何意外触发真实 DB，先把环境变量指向临时路径 */
process.env.DB_PATH = './data/test-never-created.sqlite';

describe('canTransition —— 订单状态机', () => {
  test('合法正向流转全部允许', () => {
    assert.equal(canTransition('pending', 'cooking'), true);
    assert.equal(canTransition('cooking', 'ready'), true);
    assert.equal(canTransition('ready', 'served'), true);
  });

  test('任意活跃态可取消', () => {
    assert.equal(canTransition('pending', 'cancelled'), true);
    assert.equal(canTransition('cooking', 'cancelled'), true);
    assert.equal(canTransition('ready', 'cancelled'), true);
  });

  test('跳步流转被拒绝', () => {
    assert.equal(canTransition('pending', 'ready'), false);
    assert.equal(canTransition('pending', 'served'), false);
    assert.equal(canTransition('cooking', 'served'), false);
  });

  test('终态不再流转', () => {
    assert.equal(canTransition('served', 'cooking'), false);
    assert.equal(canTransition('served', 'pending'), false);
    assert.equal(canTransition('cancelled', 'pending'), false);
    assert.equal(canTransition('cancelled', 'cooking'), false);
  });

  test('不能反向', () => {
    assert.equal(canTransition('cooking', 'pending'), false);
    assert.equal(canTransition('ready', 'cooking'), false);
    assert.equal(canTransition('served', 'ready'), false);
  });

  test('同态流转被拒绝', () => {
    assert.equal(canTransition('pending', 'pending'), false);
    assert.equal(canTransition('cooking', 'cooking'), false);
  });

  test('未知状态返回 false（不抛错）', () => {
    assert.equal(canTransition('unknown', 'cooking'), false);
    assert.equal(canTransition('pending', 'wat'), false);
  });
});

describe('safeEqual —— 常时比较', () => {
  test('相等字符串返回 true', () => {
    assert.equal(safeEqual('rusty-lake-1932', 'rusty-lake-1932'), true);
    assert.equal(safeEqual('abc', 'abc'), true);
    assert.equal(safeEqual('', ''), true);
  });

  test('不等返回 false', () => {
    assert.equal(safeEqual('abc', 'abd'), false);
    assert.equal(safeEqual('abc', 'abcd'), false); // 长度不同
    assert.equal(safeEqual('abcd', 'abc'), false);
    assert.equal(safeEqual('abc', 'ABC'), false); // 大小写敏感
  });

  test('数字会被转字符串比较', () => {
    assert.equal(safeEqual(123, 123), true);
    assert.equal(safeEqual(123, '123'), true);
    assert.equal(safeEqual(123, 124), false);
  });
});

describe('genOrderId —— 订单号生成', () => {
  test('格式：RL 前缀 + 大写字母数字', () => {
    const id = genOrderId();
    assert.match(id, /^RL[A-Z0-9]+$/);
  });

  test('连续调用应几乎不重复（10 次）', () => {
    const ids = new Set();
    for (let i = 0; i < 10; i++) ids.add(genOrderId());
    // 10 个里至少 9 个唯一（容忍同毫秒极端情况）
    assert.ok(ids.size >= 9, `重复过多: ${ids.size}/10 唯一`);
  });

  test('长度合理（6 + 4 = 10 字符 + RL 前缀）', () => {
    const id = genOrderId();
    assert.equal(id.length, 12);
  });
});

describe('normalizeRoom —— 房间号规范化', () => {
  test('去除首尾空白', () => {
    assert.equal(normalizeRoom('  207  '), '207');
    assert.equal(normalizeRoom('\t301\n'), '301');
  });

  test('空值返回空串', () => {
    assert.equal(normalizeRoom(''), '');
    assert.equal(normalizeRoom(null), '');
    assert.equal(normalizeRoom(undefined), '');
    assert.equal(normalizeRoom('   '), '');
  });

  test('截断超长（≤16）', () => {
    assert.equal(normalizeRoom('a'.repeat(20)).length, 16);
    assert.equal(normalizeRoom('a'.repeat(16)).length, 16);
  });

  test('保留特殊字符（如总统套间 A-1001）', () => {
    assert.equal(normalizeRoom('A-1001'), 'A-1001');
    assert.equal(normalizeRoom('总统套间'), '总统套间');
  });
});

describe('formatDish —— 菜品格式化', () => {
  test('完整字段映射', () => {
    const row = {
      id: 'signature-deer',
      name: '鹿先生',
      category: 'signature',
      price: 388,
      tag: '主厨私藏',
      icon: 'deer',
      descp: '描述',
      story: '小传',
      is_secret: 0,
      sort_order: 1,
      is_active: 1,
    };
    const d = formatDish(row);
    assert.equal(d.id, 'signature-deer');
    assert.equal(d.price, 388);
    assert.equal(d.desc, '描述'); // descp → desc
    assert.equal(d.story, '小传');
    assert.equal(d.secret, false);
    assert.equal(d.active, true);
  });

  test('is_secret 数值正确转布尔', () => {
    assert.equal(formatDish({ id: 'x', name: 'n', category: 'c', price: 1, tag: null, icon: 'i', descp: 'd', story: null, is_secret: 1, sort_order: 0, is_active: 1 }).secret, true);
    assert.equal(formatDish({ id: 'x', name: 'n', category: 'c', price: 1, tag: null, icon: 'i', descp: 'd', story: null, is_secret: 0, sort_order: 0, is_active: 1 }).secret, false);
  });

  test('story 为 null 时不报错', () => {
    const d = formatDish({ id: 'x', name: 'n', category: 'c', price: 1, tag: 't', icon: 'i', descp: 'd', story: null, is_secret: 0, sort_order: 0, is_active: 1 });
    assert.equal(d.story, null);
  });
});

describe('formatOrder —— 订单格式化', () => {
  test('订单 + 明细合并', () => {
    const order = {
      id: 'RL123',
      room: '207',
      status: 'pending',
      total: 500,
      note: null,
      created_at: 1700000000000,
      updated_at: 1700000000000,
      cooked_at: null,
      ready_at: null,
      served_at: null,
    };
    const items = [
      { dish_id: 'd1', dish_name: '菜1', dish_price: 100, qty: 2, subtotal: 200, note: '少盐' },
      { dish_id: 'd2', dish_name: '菜2', dish_price: 300, qty: 1, subtotal: 300, note: null },
    ];
    const o = formatOrder(order, items);
    assert.equal(o.id, 'RL123');
    assert.equal(o.items.length, 2);
    assert.equal(o.items[0].id, 'd1');
    assert.equal(o.items[0].name, '菜1');
    assert.equal(o.items[0].price, 100);
    assert.equal(o.items[0].qty, 2);
    assert.equal(o.items[0].subtotal, 200);
    assert.equal(o.items[0].note, '少盐');
    assert.equal(o.items[1].note, null);
  });

  test('空明细列表也能正常格式化', () => {
    const order = {
      id: 'RL1', room: '1', status: 'pending', total: 0, note: null,
      created_at: 1, updated_at: 1, cooked_at: null, ready_at: null, served_at: null,
    };
    const o = formatOrder(order, []);
    assert.deepEqual(o.items, []);
  });
});

describe('HttpError', () => {
  test('携带 status 和 message', () => {
    const e = new HttpError(404, '不存在');
    assert.equal(e.status, 404);
    assert.equal(e.message, '不存在');
    assert.ok(e instanceof Error);
  });

  test('可携带 detail', () => {
    const e = new HttpError(400, '参数错', { field: 'room' });
    assert.deepEqual(e.detail, { field: 'room' });
  });
});

describe('startOfLocalDay —— 本地日界', () => {
  test('返回当天 00:00:00 本地时间', () => {
    const d = new Date(2026, 6, 18, 15, 30, 0); // 2026-07-18 15:30 local
    const start = startOfLocalDay(d);
    const expected = new Date(2026, 6, 18, 0, 0, 0, 0).getTime();
    assert.equal(start, expected);
  });

  test('默认使用当前时间且 ≤ now', () => {
    const start = startOfLocalDay();
    assert.ok(start <= Date.now());
    assert.ok(Date.now() - start < 86400000);
  });
});

describe('cookieBaseOptions —— secure 开关', () => {
  test('COOKIE_SECURE=1 强制 secure', () => {
    const prev = process.env.COOKIE_SECURE;
    process.env.COOKIE_SECURE = '1';
    assert.equal(cookieBaseOptions().secure, true);
    if (prev === undefined) delete process.env.COOKIE_SECURE;
    else process.env.COOKIE_SECURE = prev;
  });

  test('COOKIE_SECURE=0 强制非 secure', () => {
    const prev = process.env.COOKIE_SECURE;
    process.env.COOKIE_SECURE = '0';
    assert.equal(cookieBaseOptions().secure, false);
    if (prev === undefined) delete process.env.COOKIE_SECURE;
    else process.env.COOKIE_SECURE = prev;
  });
});
