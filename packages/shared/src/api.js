/**
 * api.js —— 轻量 fetch 封装
 *
 * 用法：
 *   import { api } from '@rustylake/shared/api';
 *   const menu = await api.menu.list();
 *   const order = await api.orders.create({ room, items });
 *
 * 服务端默认基址由 VITE_API_BASE 注入；同源部署时为空串。
 */

export const API_BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE) || '';

async function request(path, options = {}) {
  const url = API_BASE + path;
  const opts = {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include', // 携带后厨 cookie
    ...options,
  };
  if (opts.body && typeof opts.body !== 'string') {
    opts.body = JSON.stringify(opts.body);
  }

  let res;
  try {
    res = await fetch(url, opts);
  } catch (e) {
    throw new ApiError('网络异常，请稍后重试', 0, e);
  }

  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const payload = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const msg = (payload && (payload.error || payload.message)) || `请求失败 (${res.status})`;
    throw new ApiError(msg, res.status, payload);
  }
  return payload;
}

export class ApiError extends Error {
  constructor(message, status, detail) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

export const api = {
  /* ---------- 菜单 ---------- */
  menu: {
    /** 拉取全部菜品；includeSecret=true 时带隐藏菜 */
    list(includeSecret = false) {
      const qs = includeSecret ? '?include_secret=1' : '';
      return request('/api/menu' + qs);
    },
    categories() {
      return request('/api/menu/categories');
    },
    get(id) {
      return request(`/api/menu/${encodeURIComponent(id)}`);
    },
  },

  /* ---------- 订单（住客端） ---------- */
  orders: {
    /** 创建订单：{ room, items:[{id, qty, note?}] } */
    create(body) {
      return request('/api/orders', { method: 'POST', body });
    },
    /** 当前会话最近订单 */
    last() {
      return request('/api/orders/last');
    },
    /** 当前会话历史 */
    history() {
      return request('/api/orders/history');
    },
  },

  /* ---------- 后厨端 ---------- */
  kitchen: {
    /** 登录：{ passphrase } -> { ok }（后台端也复用此登录） */
    login(passphrase) {
      return request('/api/kitchen/login', { method: 'POST', body: { passphrase } });
    },
    logout() {
      return request('/api/kitchen/logout', { method: 'POST' });
    },
    check() {
      return request('/api/kitchen/session');
    },
    /** 待处理订单列表（默认 pending+cooking+ready） */
    tickets() {
      return request('/api/kitchen/tickets');
    },
    /** 全部订单（含已送达，分页/筛选） */
    all(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return request('/api/kitchen/orders' + (qs ? '?' + qs : ''));
    },
    /** 流转状态：{ status } */
    setStatus(id, status) {
      return request(`/api/kitchen/tickets/${id}/status`, { method: 'PATCH', body: { status } });
    },
    /** 营业统计 */
    stats(range = 'today') {
      return request(`/api/kitchen/stats?range=${encodeURIComponent(range)}`);
    },
  },

  /* ---------- 后台端（admin，桌位/菜品/设置管理） ---------- */
  admin: {
    /** 桌位列表 */
    tables() {
      return request('/api/admin/tables');
    },
    /** 新建桌位 { code, label?, seats? } */
    createTable(body) {
      return request('/api/admin/tables', { method: 'POST', body });
    },
    /** 修改桌位 { code?, label?, seats?, is_active? } */
    updateTable(id, body) {
      return request(`/api/admin/tables/${id}`, { method: 'PATCH', body });
    },
    /** 删除桌位 */
    deleteTable(id) {
      return request(`/api/admin/tables/${id}`, { method: 'DELETE' });
    },
    /** 批量二维码 ZIP 路径（需 credentials 下载，非 JSON） */
    qrZipUrl(activeOnly = true) {
      return '/api/admin/tables/qr.zip' + (activeOnly ? '?active=1' : '');
    },
    /** 批量打印页路径 */
    qrPrintUrl(activeOnly = true) {
      return '/api/admin/tables/qr-print' + (activeOnly ? '?active=1' : '');
    },
    /** 分类列表（含隐藏分类 + 菜品数） */
    categories() {
      return request('/api/admin/categories');
    },
    /** 新建分类 */
    createCategory(body) {
      return request('/api/admin/categories', { method: 'POST', body });
    },
    /** 修改分类（可改 key，会迁移菜品） */
    updateCategory(key, body) {
      return request(`/api/admin/categories/${encodeURIComponent(key)}`, { method: 'PATCH', body });
    },
    /** 删除分类（仍有菜品时 409） */
    deleteCategory(key) {
      return request(`/api/admin/categories/${encodeURIComponent(key)}`, { method: 'DELETE' });
    },
    /** 重排分类 { keys: string[] }，返回重排后的完整列表 */
    reorderCategories(keys) {
      return request('/api/admin/categories/reorder', { method: 'POST', body: { keys } });
    },
    /** 菜品列表（含下架）；params: category/active/secret/q */
    dishes(params = {}) {
      const qs = new URLSearchParams(params).toString();
      return request('/api/admin/dishes' + (qs ? '?' + qs : ''));
    },
    /** 新建菜品 */
    createDish(body) {
      return request('/api/admin/dishes', { method: 'POST', body });
    },
    /** 修改菜品 */
    updateDish(id, body) {
      return request(`/api/admin/dishes/${encodeURIComponent(id)}`, { method: 'PATCH', body });
    },
    /** 删除菜品 */
    deleteDish(id) {
      return request(`/api/admin/dishes/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    /** 读取全部设置 */
    getSettings() {
      return request('/api/admin/settings');
    },
    /** 修改设置 { guest_base_url? } */
    updateSettings(body) {
      return request('/api/admin/settings', { method: 'PATCH', body });
    },
  },
};

/**
 * 本地记忆碎片管理（纯前端彩蛋，无需后端）
 * 迁移自 Phase 1 storage.js
 */
export const Memory = {
  all() {
    try {
      return JSON.parse(localStorage.getItem('rustylake.shards.v1') || '[]');
    } catch (e) {
      return [];
    }
  },
  add(shard) {
    const list = this.all();
    if (!list.includes(shard)) list.push(shard);
    localStorage.setItem('rustylake.shards.v1', JSON.stringify(list));
    return list;
  },
  count() {
    return this.all().length;
  },
};
