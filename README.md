# 锈湖旅馆 · 餐厅

> 烛光依旧摇曳，但今夜，后厨的铃，真的会响。

锈湖旅馆的扫码点餐全栈应用：住客扫码进店选菜下单，订单实时进入后厨看板；后厨可接单、流转状态、查看营业统计；后台可管理桌位、菜品与分类，并为每桌生成二维码——扫码后桌位号自动带入，无需手填。

- **后端**：Node.js + Express + SQLite（better-sqlite3）
- **前端**：Vue 3 + Vite + Pinia + Vue Router
- **架构**：npm workspaces monorepo，4 个包（shared / server / guest / kitchen）；后台页面内置于 `server/public/admin`，不是独立应用
- **实时**：SSE（Server-Sent Events）推送订单状态，后厨 / 住客秒级感知；掉线时 30s 慢轮询兜底
- **PWA**：住客菜单可离线浏览、两端均可「加到主屏」（manifest + service worker，无第三方依赖）
- **端口**：开发时 `8787` = API + 后台、`5173` = 住客、`5174` = 后厨
- **扫码点餐**：后台生成 `{base}/?room=<桌位号>` 二维码，住客扫码后房间号自动预填且锁定

---

## 🏗 项目结构

```
rustylake-hotel-app/
├── package.json                  # monorepo 根，workspaces + 启动脚本
├── .env.example                  # 环境变量样例
├── packages/
│   ├── shared/                   # 客户端/后端共用资产
│   │   └── src/
│   │       ├── icons.js          # 30 个手绘 SVG 插画（ES module，含 illustration 变体）
│   │       ├── sfx.js            # Web Audio 纯合成音效（含后厨 ring 新音色）
│   │       ├── constants.js      # 分类 / 订单状态机 / 记忆碎片 / 工具函数
│   │       ├── api.js            # 轻量 fetch 封装（含 menu/orders/kitchen/admin）
│   │       └── styles/tokens.css # design tokens（色/字/基底）
│   ├── server/                   # Express + SQLite + 内置后台（8787）
│   │   ├── public/admin/         # 原生 HTML/CSS/JS 后台，Express 直接托管 /admin/
│   │   └── src/
│   │       ├── schema.sql        # 7 张表：categories/dishes/sessions/orders/order_items/tables/settings
│   │       ├── db.js             # better-sqlite3 连接 + 自动建表
│   │       ├── seed.js           # 24 道菜 + 6 分类 + 5 示例桌位 + 默认设置
│   │       ├── util.js           # 会话/认证/状态机/格式化
│   │       ├── rateLimit.js      # 登录防爆破限流器（指数退避）
│   │       ├── index.js          # Express 入口 + 静态托管（生产模式）
│   │       ├── start.mjs         # 生产启动器（跨平台设 NODE_ENV）
│   │       └── routes/
│   │           ├── menu.js       # 菜单只读 API
│   │           ├── orders.js     # 住客下单 + 历史
│   │           ├── kitchen.js    # 后厨：口令登录 + 看板 + 状态流转 + 统计
│   │           └── admin.js      # 后台：桌位 CRUD + 菜品 CRUD + 分类 CRUD + 设置
│   ├── guest/                    # 住客端 Vue 3
│   │   └── src/
│   │       ├── views/            # Splash/Menu/Dish/Cart/Done/Orders 6 视图
│   │       ├── components/       # Navbar / RlIcon / ToastHost / MemoryBlock
│   │       ├── stores/           # Pinia: menu/cart/unlock/memory/orders/toast/kbd
│   │       └── styles/app.css    # 全部样式（迁移自 Phase 1）
│   └── kitchen/                  # 后厨端 Vue 3
│       └── src/
│           ├── views/            # Login/Board/Stats 3 视图
│           ├── components/       # KitchenHeader / RlIcon / ToastHost
│           └── stores/           # Pinia: auth / tickets / stats
```

---

## 🚀 快速开始

### 1. 安装依赖

```bash
npm install
```

> 需要 Node.js ≥ 20（better-sqlite3 需要原生编译，首次安装会稍慢）。

### 2. 配置环境变量

```bash
cp .env.example .env
# 按需修改 .env（开发默认值可直接用）
```

### 3. 初始化数据库（首次）

```bash
npm run seed
# → 已写入 6 个分类，24 道菜品
```

> 服务端首次启动时若发现菜品表为空也会自动 seed，但显式执行一次更稳。

### 4. 开发模式（住客/后厨热更新 + 8787 内置后台）

```bash
npm run dev:all
```

只启动 3 个进程、监听 3 个端口：

| 进程           | 地址                                       | 用途                                       |
| -------------- | ------------------------------------------ | ------------------------------------------ |
| Express server | **`http://localhost:8787/admin/`** | API + 内置后台；访问`8787/` 自动跳到后台 |
| 住客端 dev     | **`http://localhost:5173`**        | Vite dev + HMR，`/api` 代理到 8787       |
| 后厨端 dev     | **`http://localhost:5174`**        | Vite dev + HMR，`/api` 代理到 8787       |

> 不再有 5175。后台不是独立前端工程，文件位于 `packages/server/public/admin/`，由 Express 直接提供，因此后台与 API 永远共用 8787。

也可以分别启动：

```bash
npm run dev:server    # API + 后台：http://localhost:8787/admin/
npm run dev:guest     # 仅住客端：http://localhost:5173/
npm run dev:kitchen   # 仅后厨端：http://localhost:5174/
```

### 5. 生产构建 + 单服务部署

```bash
npm run build         # 构建 guest + kitchen 静态产物到各自 dist/
npm start             # 启动后端，生产模式自动托管 dist
```

部署后**单端口同源**访问：

| 入口   | 地址                               |
| ------ | ---------------------------------- |
| 住客端 | `http://localhost:8787/`         |
| 后厨端 | `http://localhost:8787/kitchen/` |
| 后台端 | `http://localhost:8787/admin/`   |

- `npm start` 通过 `start.mjs` 设置 `NODE_ENV=production`（跨平台，无需 `cross-env`），server 检测到生产模式后启用静态托管 + SPA fallback。
- 同源部署时后厨 cookie 自动携带，无需额外 CORS 配置。
- 临时预览构建产物但不想改环境变量：`SERVE_STATIC=1 npm run dev:server`。

---

## 🍽️ 住客端功能

| 功能          | 说明                                                                             |
| ------------- | -------------------------------------------------------------------------------- |
| 入口屏        | 烛光呼吸 + 暖光晕 + 手写标题，"进入餐厅"                                         |
| 菜单浏览      | 6 分类 Tab（招牌/前菜/主菜/甜点/饮品/主人的私藏）                                |
| 菜品详情      | 大图 + 小传彩蛋 + 口味备注输入                                                   |
| 我的餐盘      | 数量加减 + 实时合计 + 房间号 + 呼叫送达                                          |
| 订单确认      | 手写信笺回执 + 盖章动画 + 记忆碎片掉落                                           |
| 往昔来信      | 订单历史（来自后端），卡片可展开全部明细，含**后厨状态**标签与进度时间线   |
| 订单进度      | 回执页 / 历史卡片展示 pending→cooking→ready→served 四步时间线（取消单独标注） |
| 隐藏菜单      | 连点 logo 5 次解锁 Mr. Owl 私房菜                                                |
| 记忆碎片      | 集齐 8 条解锁完整密语（前端彩蛋，与后端独立）                                    |
| 音效          | Web Audio 纯合成（9 种 + 后厨铃声）                                              |
| 键盘/无障碍   | ESC 返回、←→ 切分类、SVG`<title>`                                            |
| 响应式        | 640px / 380px 双断点                                                             |
| **PWA** | 菜单可离线浏览、可「加到主屏」（manifest + service worker）                      |

**关键变化**：订单不再只存 localStorage，而是 POST 到后端入库；历史从后端拉取并附带后厨实时状态。

---

## 👨‍🍳 后厨端功能

### 登录

- 固定口令（`.env` 的 `KITCHEN_PASSPHRASE`，默认 `rusty-lake-1932`）
- 登录后 HttpOnly cookie 签发，12 小时有效
- timing-safe 比较防计时攻击

### 接单看板（`/board`）

- 4 列看板：**待接单 / 烹饪中 / 出餐待送 / 今日已送达**
- 每张工单显示：订单号、下单时间、房间号、等待分钟数、明细（含备注）、合计
- 一键推进状态（pending→cooking→ready→served）
- **取消二次确认**：点取消弹出确认框，展示订单摘要，防误触
- **小票打印**：每单可开预览（桌号/明细/备注/合计），浏览器打印
- **标题角标**：浏览器 tab 显示 `(N) 锈湖旅馆 · 后厨`；顶栏「接单看板」也有待接单 badge
- **SSE 实时推送**：新单秒级到岗自动响铃；掉线时 30s 慢轮询兜底
- **实时指示灯**：顶栏显示「实时 / 轮询」；SSE 在线绿灯脉冲，离线切兜底
- **桌面通知**（可选）：顶栏「通知」开关；标签页隐藏时新单弹出系统通知（需浏览器授权）
- 待接单列高亮血色边框

### 营业统计（`/stats`）

- 三档时间范围：今日 / 近 7 天 / 近 30 天
- 三张数据卡：订单总数、营业额、客单价
- 热销菜 Top 10（按份数 + 营收）

---

## 🛠 后台端功能（Phase 2 新增）

> 员工控制台，管理桌位并为每桌生成扫码点餐二维码。

### 登录

- 复用后厨口令（`.env` 的 `KITCHEN_PASSPHRASE`），同一套 HttpOnly cookie
- 与后厨端共用"员工"身份，一次登录可同时用后厨 + 后台

### 桌位管理（`/tables`）

- 列出所有桌位（启用/停用分组）
- 新建桌位：号码（如 `207` / `VIP-1`）、描述、座位数
- 行内编辑、停用/重新启用、删除
- 号码唯一约束，重复返回 409

### 二维码（每桌一张 + 批量）

- 点击「二维码」，由 **Express 后端**生成 SVG 二维码返回页面（不上传外部服务，不依赖前端库）
- 编码内容：`{guest_base_url}/?room=<桌位号码>`
- 「下载 SVG」一键保存，可直接打印贴桌
- 「复制链接」复制扫码 URL
- **导出 ZIP**：下载全部**启用中**桌位的 SVG + `manifest.txt` 清单（`GET /api/admin/tables/qr.zip?active=1`）
- **打印页**：新标签打开可打印 HTML（大号桌号 + 二维码 + 链接），浏览器打印即可裁切贴桌（`GET /api/admin/tables/qr-print?active=1`）
- 单桌 API：`GET /api/admin/tables/:id/qr`（返回 `image/svg+xml`），加 `?download=1` 触发浏览器下载

### 菜品管理（`/dishes`）

- 列出全部菜品（含下架 / 隐藏菜单），支持按分类、在售状态、关键词筛选
- 筛选条件写入 `sessionStorage`，刷新页面不丢失
- 新建 / 编辑：名称、分类、价格、标签、**可视化图标选择器**（缩略图 + 大图预览，方向键切换）、排序、描述、小传、在售、隐藏
- 一键上架 / 下架；删除（历史订单仍保留菜名价格快照）
- 住客菜单 API 仅返回 `is_active = 1` 的菜品

### 分类管理（`/categories`）

- 列出全部分类（含隐藏分类 + 菜品计数）
- 新建 / 编辑：名称、副标题（英文）、排序、是否隐藏
- **拖拽排序**（或 ↑↓ 按钮）：重写 `sort_order`，住客端菜单 Tab 按此顺序展示
- 改 `key` 会自动迁移该分类下的菜品（避免外键悬空）
- 删除非空分类返回 409（先迁移 / 删除菜品再删分类）
- 住客端菜单 store 改为从 `/api/menu/categories` 拉取服务端顺序，加载失败回退内置默认

### 设置（`/settings`）

- `guest_base_url`：扫码后引导住客访问的地址
  - 开发默认 `http://localhost:5173`（Vite dev server）
  - 生产部署改为实际访问 URL（局域网 IP / 域名），否则二维码扫出来打不开

### 扫码点餐闭环

```
[后台] 建桌 207 → 生成 QR → 打印贴桌
   ↓
[住客] 扫码 → http://host/?room=207 → 前端读 ?room 自动预填且锁定房间号
   ↓（住客选菜下单，房间号 207 自动带入订单）
[后厨] 看板收到 207 号房的订单 → 接单 → 烹饪 → 送达
```

住客端检测到 `?room=` 时：

- 房间号字段自动填入并标记「扫码带入」标签
- 字段 `readonly` 锁定，防止误改
- 提供「改为手动输入」按钮解锁（如需让住客改房间）

---

## 🔌 API 总览

### 住客（匿名，cookie 会话）

| Method | Path                     | 说明                                       |
| ------ | ------------------------ | ------------------------------------------ |
| GET    | `/api/health`          | 健康检查                                   |
| GET    | `/api/menu`            | 菜品列表（`?include_secret=1` 带隐藏菜） |
| GET    | `/api/menu/categories` | 分类列表                                   |
| GET    | `/api/menu/:id`        | 单个菜品                                   |
| POST   | `/api/orders`          | 下单`{ room, items:[{id,qty,note?}] }`   |
| GET    | `/api/orders/last`     | 当前会话最近订单                           |
| GET    | `/api/orders/history`  | 当前会话历史（≤50）                       |

### 后厨（需登录）

| Method | Path                                | 说明                                  |
| ------ | ----------------------------------- | ------------------------------------- |
| POST   | `/api/kitchen/login`              | 口令登录`{ passphrase }`            |
| POST   | `/api/kitchen/logout`             | 登出                                  |
| GET    | `/api/kitchen/session`            | 检查登录态                            |
| GET    | `/api/kitchen/tickets`            | 活跃订单（pending+cooking+ready）     |
| GET    | `/api/kitchen/orders`             | 全部订单（`?status=&date=&limit=`） |
| PATCH  | `/api/kitchen/tickets/:id/status` | 流转状态`{ status }`                |
| GET    | `/api/kitchen/stats?range=`       | 营业统计（today/week/month）          |
| GET    | `/api/stream/kitchen`             | 后厨 SSE 实时流（需登录）             |
| GET    | `/api/stream/orders`              | 住客 SSE 实时流（cookie session）     |

### 后台（需登录，复用后厨 cookie）

| Method | Path                              | 说明                                                          |
| ------ | --------------------------------- | ------------------------------------------------------------- |
| GET    | `/api/admin/tables`             | 桌位列表                                                      |
| POST   | `/api/admin/tables`             | 新建桌位`{ code, label?, seats? }`                          |
| PATCH  | `/api/admin/tables/:id`         | 修改`{ code?, label?, seats?, is_active? }`                 |
| DELETE | `/api/admin/tables/:id`         | 删除桌位                                                      |
| GET    | `/api/admin/tables/:id/qr`      | 生成桌位二维码 SVG（`?download=1` 触发下载）                |
| GET    | `/api/admin/tables/qr.zip`      | 批量导出 ZIP（`?active=1` 仅启用桌）                        |
| GET    | `/api/admin/tables/qr-print`    | 批量打印页 HTML（`?active=1`，`?autoprint=1` 自动调打印） |
| GET    | `/api/admin/categories`         | 分类列表（含菜品数）                                          |
| POST   | `/api/admin/categories`         | 新建分类                                                      |
| PATCH  | `/api/admin/categories/:key`    | 修改分类（改 key 会迁移菜品）                                 |
| DELETE | `/api/admin/categories/:key`    | 删除分类（有菜品则 409）                                      |
| POST   | `/api/admin/categories/reorder` | 重排`{ keys: string[] }`                                    |
| GET    | `/api/admin/dishes`             | 菜品列表（含下架；`?category=&active=&secret=&q=`）         |
| POST   | `/api/admin/dishes`             | 新建菜品                                                      |
| PATCH  | `/api/admin/dishes/:id`         | 修改菜品（含上下架、改价）                                    |
| DELETE | `/api/admin/dishes/:id`         | 删除菜品                                                      |
| GET    | `/api/admin/settings`           | 读取设置                                                      |
| PATCH  | `/api/admin/settings`           | 修改设置`{ guest_base_url? }`                               |

### 订单状态机

```
pending ──→ cooking ──→ ready ──→ served
   │           │          │
   └───────────┴──────────┴──→ cancelled
```

非法流转（如 ready→cooking）会被服务端拒绝（409）。

---

## 🗄 数据模型（SQLite）

- **categories** — 6 分类（key/label/subtitle/sort_order/is_secret）
- **dishes** — 24 道菜（id/name/category/price/tag/icon/descp/story/is_secret）
- **sessions** — 住客匿名会话（cookie token，30 天 TTL）
- **orders** — 订单主表（id/session_id/room/status/total/各阶段时间戳）
- **order_items** — 订单明细（含下单时的菜名/价格快照）
- **tables** — 桌位（code/label/seats/is_active）—— 扫码点餐基础实体
- **settings** — 键值设置（当前仅 `guest_base_url`）

订单明细**快照**菜品名称与价格——即便后续菜品改价或下架，历史订单仍准确。

---

## 🎨 与 Phase 1 的一致性

Phase 2 完整保留 Phase 1 的视觉语言：

- 同一套 design tokens（牛皮纸 / 墨色 / 血色）
- 同一套手绘 SVG 插画（`shared/icons.js`，现 30 个 key，含 illustration 变体）
- 同一套 Web Audio 合成音效（迁移到 `shared/sfx.js`）
- 同一套手绘抖动滤镜（feTurbulence + feDisplacementMap）
- 同一份 24 道菜文案与故事

仅菜单/订单从静态/localStorage 改为后端 API，前端体验零退化。

---

## 🔧 常见操作

```bash
# 跑全部测试（状态机/限流/格式化等 35 个单元测试）
npm test

# 跑端到端验证（起 server + 验证防爆破/限流恢复/健康检查日志，12 项）
node packages/server/test/e2e.mjs

# 重置数据库（开发期）
rm packages/server/data/rustylake.sqlite*
npm run seed

# 只跑后端语法检查
npm --workspace @rustylake/server run check

# 单独构建某个前端
npm --workspace @rustylake/guest run build
npm --workspace @rustylake/kitchen run build
```

---

## ⚠️ 生产部署须知

1. **改口令与密钥**：`.env` 的 `KITCHEN_PASSPHRASE` 和 `COOKIE_SECRET` 必须改为强随机值（`COOKIE_SECRET` 用于 signed cookie）
2. **CORS 白名单**：`CORS_ORIGIN` 不要用 `*`，明确列出允许的来源
3. **HTTPS / Cookie Secure**：生产默认 `secure: true`；可用 `COOKIE_SECURE=0/1` 强制覆盖
4. **反代**：nginx 反代时保持默认 `TRUST_PROXY=1`（生产），使 `req.ip` / 限流 IP 正确；本地开发默认不信任
5. **数据备份**：SQLite 文件在 `packages/server/data/`，定期备份
6. **反向代理**：建议用 nginx 反代到 Express 单端口，住客 `/` + 后厨 `/kitchen/` 同源

## 📲 PWA（可安装 / 离线）

- **manifest**：`packages/{guest,kitchen}/public/manifest.webmanifest`；住客 scope `/`、后厨 scope `/kitchen/`
- **service worker**：
  - 住客 `sw.js` —— app shell 预缓存、`/api/menu*` network-first（**菜单可离线浏览**）、静态资源 cache-first；下单 / SSE 永走网络
  - 后厨 `sw.js` —— 仅缓存 app shell 与静态资源；**所有 `/api/*` 永走网络**（工单必须实时）
- **预缓存清单（加速首次加载）**：Vite 插件 `packages/shared/vite/precache-manifest.js` 在 `npm run build` 时扫描 dist，写出 `precache-manifest.json`（含全部 hashed JS/CSS + app shell）。SW 在 install 时拉取该清单并预热到 Cache Storage——首次访问即可全量本地命中，二次加载近乎瞬时
- **图标**：由 `npm run icons`（`node scripts/gen-icons.mjs packages/guest packages/kitchen`）生成（纯 Node，无 sharp/canvas 依赖），产出 `icon.svg` + `icon-192.png` + `icon-512.png` + `maskable-512.png`
- **注册**：`packages/shared/src/pwa.js` 的 `registerSW()`；**开发模式（5173/5174）不注册**，避免缓存干扰 HMR
- **iOS**：`apple-touch-icon` / `apple-mobile-web-app-*` meta 已就绪，加到主屏后全屏运行

> Service Worker 仅在生产同源部署（`npm start`，8787）下生效。开发用 Vite，不注册 SW。预缓存清单在 `npm run build` 时自动生成。

## 🛡 健壮性

- **登录防爆破**：后厨口令连续失败 5 次起锁，指数退避（5s → 10s → 20s → … 上限 60s），锁定期内即使口令正确也拒；按 IP（`X-Forwarded-For` 优先，需 trust proxy）计数
- **下单防刷**：同一 IP 默认每分钟最多 15 单（`ORDER_RATE_MAX` / `ORDER_RATE_WINDOW_MS` 可调），超限 429
- **Signed Cookie**：住客会话与后厨登录态均经 `COOKIE_SECRET` 签名；兼容读取旧的未签名 cookie
- **优雅关闭**：收到 `SIGTERM`/`SIGINT` 时停接新连接、等在途请求（≤10s）、关 DB（flush WAL）、退出；K8s/Docker 滚动更新友好
- **健康检查静默**：`/api/health` 不进请求日志，避免被探活刷屏
- **轮询节流**：后厨 / 住客均改用 **SSE 实时推送**（秒级）；浏览器 EventSource 自动重连，掉线时 30s 慢轮询兜底；页面隐藏时暂停兜底轮询
- **心跳保活**：SSE 每 25s 发注释帧，防止中间代理 30s 超时断连
- **订单明细批量查询**：看板/历史避免 N+1
- **会话清理**：启动时清理 30 天未访问的住客 session
- **订单状态机**：服务端强约束 `pending→cooking→ready→served`（及任意态→`cancelled`），跳步/反向被拒（409）
- **价格快照**：订单明细存下单时的菜名+价格，菜品改价/下架后历史仍准确
- **今日统计**：使用本地日历日 00:00 作为日界

---

---

## 🎨 菜品手绘插画

- 位于 `packages/shared/src/icons.js`：统一 64×64 墨线 SVG，**无外部图片版权**
- 在原有剪影上扩展：盘缘、蒸汽、点缀线、虚线插画框（`variant: 'illustration'`）
- 新增 `mushroom` / `soup` / `bread` / `cheese` 等通用插画 key
- 导出 `ICON_KEYS` / `DISH_ICON_KEYS` / `isValidIcon`；后台建菜白名单与之同步
- 住客菜单卡 + 详情页使用大尺寸 illustration 变体（带虚线圆框与素描滤镜）

## 🔮 后续可扩展

- SSE 跨多进程时换 Redis Pub/Sub（当前单进程内存 Hub，MVP 够用）
- 可选：为每道菜单独绘制差异化插画（当前按 icon key 共享）

---

## 📜 IP 致敬声明

本项目为粉丝向的**非商业同人创作**，致敬 Rusty Lake 系列解谜游戏。所有菜品文案为原创二次创作，不使用游戏原始美术与音频素材。「锈湖旅馆 / Rusty Lake」名称及相关角色版权归 **Rusty Lake Studio** 所有。
