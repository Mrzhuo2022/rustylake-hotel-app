/**
 * seed.js —— 初始化菜单数据
 *
 * 用法：npm --workspace @rustylake/server run seed
 * 幂等：已存在的分类/菜品会跳过（不覆盖后台的修改）
 * 强制覆盖回种子数据：npm --workspace @rustylake/server run seed -- --force
 */

import 'dotenv/config';
import { networkInterfaces } from 'node:os';
import { getDb } from './db.js';

/**
 * 自动检测本机局域网 IPv4 地址
 * 优先 192.168.x.x（最常见家用路由器），再 10.x.x.x，再 172.16-31.x.x
 */
function detectLanIPv4() {
  try {
    const interfaces = networkInterfaces();
    const privateIPs = [];
    for (const [, addrs] of Object.entries(interfaces)) {
      for (const addr of addrs || []) {
        if (addr.internal || addr.family !== 'IPv4') continue;
        if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(addr.address)) {
          privateIPs.push(addr.address);
        }
      }
    }
    if (privateIPs.length === 0) return null;
    // 优先 192.168
    return privateIPs.find((ip) => ip.startsWith('192.168.')) || privateIPs[0];
  } catch {
    return null;
  }
}

const CATEGORIES = [
  { key: 'signature', label: '招牌', subtitle: "Chef's Secrets", sort_order: 1, is_secret: 0 },
  { key: 'starter', label: '前菜', subtitle: 'Overture', sort_order: 2, is_secret: 0 },
  { key: 'main', label: '主菜', subtitle: 'Main Course', sort_order: 3, is_secret: 0 },
  { key: 'dessert', label: '甜点', subtitle: 'Epilogue', sort_order: 4, is_secret: 0 },
  { key: 'drink', label: '饮品', subtitle: 'Elixir', sort_order: 5, is_secret: 0 },
  { key: 'owl', label: '主人的私藏', subtitle: "Mr. Owl's Table", sort_order: 99, is_secret: 1 },
];

/**
 * 菜品数据 —— 迁移自 Phase 1 data.js
 * 字段：id, name, category, price, tag, icon, descp, story?, is_secret
 */
const DISHES = [
  /* ---------- 招牌（彩蛋） ---------- */
  {
    id: 'signature-deer',
    name: '鹿先生 · 红酒慢炖肩肉',
    category: 'signature',
    price: 388,
    tag: '主厨私藏',
    icon: 'deer',
    descp: '澳洲和牛肩肉以 1982 年的波尔多慢炖十二时辰，佐黑松露泥与焦糖洋葱。肉质酥软得仿佛能记住每一句它听过的低语。',
    story: '用最体面的方式，告别一位绅士。他端坐着，饮下最后一杯酒，礼貌得令人心碎。',
    sort_order: 1,
  },
  {
    id: 'signature-boar',
    name: '野猪先生 · 蜜汁烤肋排',
    category: 'signature',
    price: 328,
    tag: '主厨私藏',
    icon: 'boar',
    descp: '伊比利亚黑猪肋排裹野花蜜与丁香，果木明火炙烤。油脂在高温下歌唱，甜腻得令人短暂忘却所有事。',
    story: '贪婪者的最后一餐，格外丰盛。他吃得满嘴流油，从未察觉自己正一点点变成盘中之物。',
    sort_order: 2,
  },
  {
    id: 'signature-pigeon',
    name: '鸽子夫人 · 奶油松露浓汤',
    category: 'signature',
    price: 268,
    tag: '主厨私藏',
    icon: 'pigeon',
    descp: '老母鸡与白松露慢熬六小时，淋双层奶油，撒现刨帕玛森。温柔得像一封迟到了二十年的信。',
    story: '温柔的味道，藏住所有秘密。她总是轻声细语，仿佛稍一用力，纸屑就会从喉咙里飞出来。',
    sort_order: 3,
  },
  {
    id: 'signature-rabbit',
    name: '兔子先生 · 香草烤腿配魔术豆',
    category: 'signature',
    price: 358,
    tag: '主厨私藏',
    icon: 'rabbit',
    descp: '法式兔腿以迷迭香、百里香、月桂叶腌渍过夜，配以一颗会"消失"的魔术糖豆。吃完前请勿眨眼。',
    story: '魔术师的谢幕，从未失败。他从帽子里掏出过白鸽、玫瑰与怀表，唯独这次，掏出的是自己。',
    sort_order: 4,
  },
  {
    id: 'signature-pheasant',
    name: '野鸡夫人 · 松露野菌千层',
    category: 'signature',
    price: 348,
    tag: '主厨私藏',
    icon: 'pheasant',
    descp: '散养野鸡肉层层夹入牛肝菌、羊肚菌与黑松露片，淋白葡萄酒奶油酱。每一层都华美得像一件礼服。',
    story: '华丽的羽毛，终将归于尘土。她对着镜子整理了整整三小时，仿佛知道这是最后一次被人看见。',
    sort_order: 5,
  },

  /* ---------- 前菜 ---------- */
  {
    id: 'starter-salmon',
    name: '烟熏三文鱼配酸豆',
    category: 'starter',
    price: 88,
    tag: '冷盘',
    icon: 'fish',
    descp: '冷烟熏三文鱼薄切，缀以酸豆、红洋葱与莳萝奶油。海洋的咸涩，像一声未说出口的叹息。',
    sort_order: 11,
  },
  {
    id: 'starter-egg',
    name: '黑松露温泉蛋',
    category: 'starter',
    price: 78,
    tag: '热盘',
    icon: 'egg',
    descp: '62℃ 慢煮一小时，戳破蛋黄的瞬间，现刨意大利黑松露如雪落下。',
    sort_order: 12,
  },
  {
    id: 'starter-tart',
    name: '黑松露蘑菇挞',
    category: 'starter',
    price: 68,
    tag: '酥皮',
    icon: 'tart',
    descp: '黄油酥皮托着三种野生菌菇，淋松露蜂蜜。酥脆声里藏着森林深处的回响。',
    sort_order: 13,
  },
  {
    id: 'starter-foie',
    name: '鹅肝无花果酱',
    category: 'starter',
    price: 128,
    tag: '招牌前菜',
    icon: 'honey',
    descp: '煎鹅肝配酒渍无花果与烤面包片。肥美与酸甜在舌尖和解。',
    sort_order: 14,
  },

  /* ---------- 主菜 ---------- */
  {
    id: 'main-steak',
    name: '战斧牛排（500g）',
    category: 'main',
    price: 468,
    tag: '主厨推荐',
    icon: 'steak',
    descp: '澳洲 M5 和牛战斧，明火炙烤至三分熟，配海盐与迷迭香黄油。肉汁在刀刃下奔涌。',
    sort_order: 21,
  },
  {
    id: 'main-cod',
    name: '香煎银鳕鱼',
    category: 'main',
    price: 268,
    tag: '轻食',
    icon: 'cod',
    descp: '智利银鳕鱼煎至金黄，配藏红花米饭与柠檬黄油汁。皮脆肉嫩，像一场克制的告白。',
    sort_order: 22,
  },
  {
    id: 'main-lamb',
    name: '慢炖羊小腿',
    category: 'main',
    price: 228,
    tag: '主厨推荐',
    icon: 'lamb',
    descp: '羊小腿红酒慢炖至脱骨，佐薄荷豌豆泥。一触即散，无需用力。',
    sort_order: 23,
  },
  {
    id: 'main-pasta',
    name: '黑松露奶油意面',
    category: 'main',
    price: 148,
    tag: '主食',
    icon: 'pasta',
    descp: '手工新鲜宽面裹满帕玛森奶油酱，整颗黑松露现刨。碳水与脂肪的合谋。',
    sort_order: 24,
  },

  /* ---------- 甜点 ---------- */
  {
    id: 'dessert-lava',
    name: '黑巧熔岩蛋糕',
    category: 'dessert',
    price: 58,
    tag: '人气',
    icon: 'lava',
    descp: '比利时 70% 黑巧，切开的瞬间熔浆奔涌。配香草冰淇淋，冷热交锋。',
    sort_order: 31,
  },
  {
    id: 'dessert-creme',
    name: '焦糖布丁',
    category: 'dessert',
    price: 48,
    tag: '经典',
    icon: 'creme',
    descp: '法国传统配方，表层焦糖以喷枪现场炙烤。敲碎的脆响，是一餐的休止符。',
    sort_order: 32,
  },
  {
    id: 'dessert-tiramisu',
    name: '提拉米苏',
    category: 'dessert',
    price: 52,
    tag: '经典',
    icon: 'tiramisu',
    descp: '马斯卡彭奶酪与浓缩咖啡浸润的手指饼干。带我去——或者，别带我去。',
    sort_order: 33,
  },
  {
    id: 'dessert-sorbet',
    name: '血橙冰沙',
    category: 'dessert',
    price: 42,
    tag: '清爽',
    icon: 'sorbet',
    descp: '西西里血橙现榨，颜色像晚霞，也像别的什么。清口，醒神。',
    sort_order: 34,
  },

  /* ---------- 饮品 ---------- */
  {
    id: 'drink-special',
    name: '锈湖特调鸡尾酒',
    category: 'drink',
    price: 98,
    tag: '限调配额',
    icon: 'cocktail',
    descp: '金酒、接骨木花、紫罗兰利口酒与一勺柠檬汁。色泽幽蓝，倒影里偶尔会出现不属于你的脸。',
    story: '本旅馆招牌。配方由已故调酒师留下，请勿询问第三滴紫色液体的来源。',
    sort_order: 41,
  },
  {
    id: 'drink-red',
    name: '红葡萄酒（杯）',
    category: 'drink',
    price: 68,
    tag: '酒水',
    icon: 'wine',
    descp: '智利赤霞珠，单宁柔顺。适合独酌，也适合佯装欢聚。',
    sort_order: 42,
  },
  {
    id: 'drink-coffee',
    name: '手冲单品咖啡',
    category: 'drink',
    price: 38,
    tag: '无酒精',
    icon: 'coffee',
    descp: '埃塞俄比亚耶加雪菲，柑橘与茉莉花香。提神，也许会提点别的。',
    sort_order: 43,
  },
  {
    id: 'drink-tea',
    name: '草本安神茶',
    category: 'drink',
    price: 32,
    tag: '无酒精',
    icon: 'tea',
    descp: '洋甘菊、薰衣草、缬草。助眠。睡前饮用，建议锁好房门。',
    sort_order: 44,
  },

  /* ---------- 隐藏菜单：猫头鹰先生 Mr. Owl ---------- */
  {
    id: 'owl-memory',
    name: '猫头鹰先生 · 记忆方块甜酒',
    category: 'owl',
    price: 999,
    tag: '主人私藏',
    icon: 'owl',
    is_secret: 1,
    descp: '盛于黑色立方樽中，液面凝立方不动。饮下它，你会想起一些从未发生过的事——也可能，它们即将发生。仅限受邀者点选。',
    story: '猫头鹰先生是这家旅馆真正的主人。他从未离开过那张扶手椅，也从未真正坐在那里。每一位客人的记忆，都化作方块，沉在他的酒窖深处。',
    sort_order: 91,
  },
  {
    id: 'owl-past',
    name: '猫头鹰先生 · 过往与未来浓汤',
    category: 'owl',
    price: 1314,
    tag: '主人私藏',
    icon: 'owl',
    is_secret: 1,
    descp: '汤面映出的不是你的脸，而是十年前的你，与十年后的你。三者同饮，互不相识。主厨建议：空腹，独处，关灯。',
    story: '"过去、现在、未来，同时上桌。"猫头鹰先生这样说。他的眼睛在黑暗里转动，像两枚永远不会落下的方块。',
    sort_order: 92,
  },
  {
    id: 'owl-finale',
    name: '猫头鹰先生 · 终局之宴',
    category: 'owl',
    price: 3344,
    tag: '终章',
    icon: 'owl',
    is_secret: 1,
    descp: '一道没有名字的菜。侍者会端上空盘，你却会感到饱足。账单永远无法结清——因为你即将成为菜单的一部分。',
    story: '欢迎来到锈湖。你以为是你在用餐，其实，从一开始，你就是被招待的那一位。',
    sort_order: 93,
  },
];

function seed() {
  const db = getDb();
  const force = process.argv.includes('--force');

  // 默认 OR IGNORE：不覆盖后台改过的数据；--force 才回写种子数据
  const insertCat = force
    ? db.prepare(`
        INSERT INTO categories (key, label, subtitle, sort_order, is_secret)
        VALUES (@key, @label, @subtitle, @sort_order, @is_secret)
        ON CONFLICT(key) DO UPDATE SET
          label=excluded.label, subtitle=excluded.subtitle,
          sort_order=excluded.sort_order, is_secret=excluded.is_secret
      `)
    : db.prepare(`
        INSERT OR IGNORE INTO categories (key, label, subtitle, sort_order, is_secret)
        VALUES (@key, @label, @subtitle, @sort_order, @is_secret)
      `);
  const insertDish = force
    ? db.prepare(`
        INSERT INTO dishes (id, name, category, price, tag, icon, descp, story, is_secret, sort_order, is_active)
        VALUES (@id, @name, @category, @price, @tag, @icon, @descp, @story, @is_secret, @sort_order, 1)
        ON CONFLICT(id) DO UPDATE SET
          name=excluded.name, category=excluded.category, price=excluded.price,
          tag=excluded.tag, icon=excluded.icon, descp=excluded.descp, story=excluded.story,
          is_secret=excluded.is_secret, sort_order=excluded.sort_order
      `)
    : db.prepare(`
        INSERT OR IGNORE INTO dishes (id, name, category, price, tag, icon, descp, story, is_secret, sort_order, is_active)
        VALUES (@id, @name, @category, @price, @tag, @icon, @descp, @story, @is_secret, @sort_order, 1)
      `);

  const tx = db.transaction(() => {
    for (const c of CATEGORIES) insertCat.run(c);
    for (const d of DISHES) {
      insertDish.run({ ...d, story: d.story || null, is_secret: d.is_secret || 0 });
    }
    // 示例桌位 + 默认设置（首次 seed 才插，避免覆盖用户改动）
    const tableCount = db.prepare('SELECT COUNT(*) AS n FROM tables').get().n;
    if (tableCount === 0) {
      const insertTable = db.prepare(
        `INSERT INTO tables (code, label, seats, is_active, created_at, updated_at)
         VALUES (@code, @label, @seats, 1, @t, @t)`,
      );
      const t = Date.now();
      const samples = [
        { code: '101', label: '大厅窗边双人座', seats: 2 },
        { code: '102', label: '大厅四人座', seats: 4 },
        { code: '201', label: '二楼雅间', seats: 6 },
        { code: '207', label: '二楼角落双人座', seats: 2 },
        { code: 'VIP-1', label: '贵宾包间', seats: 8 },
      ];
      for (const tb of samples) insertTable.run({ ...tb, t });
    }
    // 默认对外访问地址（开发用；生产请改为局域网 IP 或域名）
    const insertSetting = db.prepare(
      `INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`,
    );
    insertSetting.run(
      'guest_base_url',
      process.env.GUEST_BASE_URL || 'http://localhost:5173',
      Date.now(),
    );
  });
  tx();

  const catCount = db.prepare('SELECT COUNT(*) AS n FROM categories').get().n;
  const dishCount = db.prepare('SELECT COUNT(*) AS n FROM dishes').get().n;
  const tableCount = db.prepare('SELECT COUNT(*) AS n FROM tables').get().n;
  console.log(`✓ 已写入 ${catCount} 个分类，${dishCount} 道菜品，${tableCount} 个桌位`);
}

// 直接执行
seed();
console.log('种子数据初始化完成。');
