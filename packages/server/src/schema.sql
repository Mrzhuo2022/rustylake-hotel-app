-- 锈湖旅馆 Phase 2 数据库 schema
-- SQLite，better-sqlite3 同步驱动

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- 分类
CREATE TABLE IF NOT EXISTS categories (
  key        TEXT PRIMARY KEY,           -- 'signature' / 'starter' / ...
  label      TEXT NOT NULL,              -- 中文显示名
  subtitle   TEXT,                       -- 英文副标题
  sort_order INTEGER NOT NULL DEFAULT 0, -- 排序
  is_secret  INTEGER NOT NULL DEFAULT 0  -- 1=隐藏分类（连点 logo 解锁）
);

-- 菜品
CREATE TABLE IF NOT EXISTS dishes (
  id         TEXT PRIMARY KEY,           -- 'signature-deer'
  name       TEXT NOT NULL,
  category   TEXT NOT NULL,              -- categories.key
  price      INTEGER NOT NULL,           -- 单价（分→元；这里直接用元，整数）
  tag        TEXT,                       -- '主厨私藏' / '冷盘'
  icon       TEXT NOT NULL,              -- 图标 key（对应 shared/icons.js）
  descp      TEXT NOT NULL,              -- 描述（desc 是 SQL 保留字，用 descp）
  story      TEXT,                       -- 招牌菜小传
  is_secret  INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active  INTEGER NOT NULL DEFAULT 1, -- 下架 = 0
  FOREIGN KEY (category) REFERENCES categories(key)
);

CREATE INDEX IF NOT EXISTS idx_dishes_category ON dishes(category);
CREATE INDEX IF NOT EXISTS idx_dishes_active ON dishes(is_active);

-- 会话（住客匿名会话，浏览器 cookie 携带）
CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,           -- 随机 token
  created_at INTEGER NOT NULL,           -- 创建时间戳（ms）
  last_seen  INTEGER NOT NULL,
  room       TEXT                        -- 最近一次填写的房间号
);

-- 订单
CREATE TABLE IF NOT EXISTS orders (
  id         TEXT PRIMARY KEY,           -- 'RL' + base36 时间戳
  session_id TEXT,                       -- 关联匿名会话
  room       TEXT NOT NULL,              -- 送达房间号
  status     TEXT NOT NULL DEFAULT 'pending',  -- pending/cooking/ready/served/cancelled
  total      INTEGER NOT NULL DEFAULT 0, -- 合计（元）
  note       TEXT,                       -- 整单备注（预留）
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  cooked_at  INTEGER,                    -- 进入 cooking 的时间
  ready_at   INTEGER,                    -- 进入 ready 的时间
  served_at  INTEGER,                    -- 送达时间
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_session ON orders(session_id);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);

-- 订单明细
CREATE TABLE IF NOT EXISTS order_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id   TEXT NOT NULL,
  dish_id    TEXT NOT NULL,
  dish_name  TEXT NOT NULL,              -- 下单时快照
  dish_price INTEGER NOT NULL,           -- 下单时快照（元）
  qty        INTEGER NOT NULL DEFAULT 1,
  subtotal   INTEGER NOT NULL,           -- = price * qty
  note       TEXT,                       -- 单道菜备注
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);

-- 桌位/房间（扫码点餐的基础实体）
-- code 是 QR 编码的号码（如 "207"），label 是中文描述（如 "窗边双人座"）
CREATE TABLE IF NOT EXISTS tables (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  code       TEXT NOT NULL UNIQUE,           -- 桌位号码，唯一，QR 中编码
  label      TEXT,                            -- 描述（可选）
  seats      INTEGER NOT NULL DEFAULT 2,      -- 座位数
  is_active  INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tables_active ON tables(is_active);
CREATE INDEX IF NOT EXISTS idx_tables_code ON tables(code);

-- 键值设置（如 guest_base_url，用于拼接扫码后访问的绝对 URL）
CREATE TABLE IF NOT EXISTS settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  INTEGER NOT NULL
);
