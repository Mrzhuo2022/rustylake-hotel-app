/**
 * 常量 —— 客户端与服务端共用的枚举与不可变数据
 */

/** 菜品分类（与 DB categories.key 对齐） */
export const CATEGORIES = [
  { key: 'signature', label: '招牌', subtitle: "Chef's Secrets" },
  { key: 'starter', label: '前菜', subtitle: 'Overture' },
  { key: 'main', label: '主菜', subtitle: 'Main Course' },
  { key: 'dessert', label: '甜点', subtitle: 'Epilogue' },
  { key: 'drink', label: '饮品', subtitle: 'Elixir' },
  /** 隐藏分类：连点 logo 5 次解锁 */
  { key: 'owl', label: '主人的私藏', subtitle: "Mr. Owl's Table", secret: true },
];

/** 公开分类键（不含 owl） */
export const PUBLIC_CATEGORY_KEYS = CATEGORIES.filter((c) => !c.secret).map((c) => c.key);

/**
 * 订单状态机（后厨流转）
 *   pending  —— 待接单（住客刚下单）
 *   cooking  —— 烹饪中
 *   ready    —— 出餐待送达
 *   served   —— 已送达
 *   cancelled—— 已取消
 */
export const ORDER_STATUS = {
  PENDING: 'pending',
  COOKING: 'cooking',
  READY: 'ready',
  SERVED: 'served',
  CANCELLED: 'cancelled',
};

/** 状态展示（中文/颜色 token） */
export const ORDER_STATUS_META = {
  pending: { label: '待接单', color: 'var(--blood)', next: 'cooking' },
  cooking: { label: '烹饪中', color: 'var(--sepia)', next: 'ready' },
  ready: { label: '出餐待送', color: 'var(--ink-2)', next: 'served' },
  served: { label: '已送达', color: 'var(--ink-faint)', next: null },
  cancelled: { label: '已取消', color: 'var(--ink-faint)', next: null },
};

/** 状态流转顺序（用于后厨看板列） */
export const KITCHEN_COLUMNS = ['pending', 'cooking', 'ready', 'served'];

/** 记忆碎片（彩蛋，与 Phase 1 一致） */
export const MEMORY_SHARDS = [
  '你依稀记得，有人为你打开过那扇门。',
  '湖面平静得不像真的。水下有眼睛。',
  '五位客人。五道菜。没有人离开。',
  '猫头鹰先生从不付账。他只是在等。',
  '方块沉入湖底时，没有发出声音。',
  '你曾来过这里。你不记得了。',
  '记忆可以被食用。味道是苦的。',
  '锈湖的水，永远不会结冰。',
];

export const MEMORY_FULL =
  '你集齐了所有记忆。现在，你终于想起——你既是住客，也是菜单。锈湖旅馆永远为你保留着那个房间。';

/** localStorage key 命名空间（迁移自 Phase 1） */
export const STORAGE_KEYS = {
  cart: 'rustylake.cart.v1',
  room: 'rustylake.room.v1',
  orders: 'rustylake.orders.v1',
  lastOrder: 'rustylake.lastOrder.v1',
  shards: 'rustylake.shards.v1',
  notes: 'rustylake.notes.v1',
  sfxEnabled: 'rustylake.sfx.enabled',
  owlUnlocked: 'rustylake.owl.unlocked',
};

/** 金额格式化 */
export function money(n) {
  return '¥' + Number(n || 0);
}

/** 简易 HTML 转义（用于非 Vue 场景） */
export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
