import { renderIcon, DISH_ICON_KEYS, ICON_KEYS, isValidIcon } from '/shared/icons.js';

/** 后台优先展示菜品向图标，末尾附 UI 图标（少数场景） */
const ICON_OPTIONS = [
  ...DISH_ICON_KEYS,
  ...ICON_KEYS.filter((k) => !DISH_ICON_KEYS.includes(k)),
];

const state = {
  tables: [],
  dishes: [],
  categories: [],
  settings: { guest_base_url: '' },
  currentQrTable: null,
  currentView: 'tables',
  catDraggedKey: null,
  catReordering: false,
};

const els = {
  loginView: document.querySelector('#login-view'),
  adminView: document.querySelector('#admin-view'),
  loginForm: document.querySelector('#login-form'),
  passphrase: document.querySelector('#passphrase'),
  loginError: document.querySelector('#login-error'),
  logoutButton: document.querySelector('#logout-button'),
  kitchenLink: document.querySelector('#kitchen-link'),
  tabs: [...document.querySelectorAll('.tab')],
  tablesPanel: document.querySelector('#tables-panel'),
  dishesPanel: document.querySelector('#dishes-panel'),
  categoriesPanel: document.querySelector('#categories-panel'),
  settingsPanel: document.querySelector('#settings-panel'),
  tableCount: document.querySelector('#table-count'),
  activeCount: document.querySelector('#active-count'),
  baseUrlLabel: document.querySelector('#base-url-label'),
  newTableButton: document.querySelector('#new-table-button'),
  exportQrZip: document.querySelector('#export-qr-zip'),
  printQr: document.querySelector('#print-qr'),
  tableLoading: document.querySelector('#table-loading'),
  tableEmpty: document.querySelector('#table-empty'),
  tableError: document.querySelector('#table-error'),
  tableList: document.querySelector('#table-list'),
  tableDialog: document.querySelector('#table-dialog'),
  tableForm: document.querySelector('#table-form'),
  dialogTitle: document.querySelector('#dialog-title'),
  tableId: document.querySelector('#table-id'),
  tableCode: document.querySelector('#table-code'),
  tableLabel: document.querySelector('#table-label'),
  tableSeats: document.querySelector('#table-seats'),
  tableFormError: document.querySelector('#table-form-error'),
  dishCount: document.querySelector('#dish-count'),
  dishActiveCount: document.querySelector('#dish-active-count'),
  dishOffCount: document.querySelector('#dish-off-count'),
  dishFilterCategory: document.querySelector('#dish-filter-category'),
  dishFilterActive: document.querySelector('#dish-filter-active'),
  dishFilterQ: document.querySelector('#dish-filter-q'),
  newDishButton: document.querySelector('#new-dish-button'),
  dishLoading: document.querySelector('#dish-loading'),
  dishEmpty: document.querySelector('#dish-empty'),
  dishError: document.querySelector('#dish-error'),
  dishList: document.querySelector('#dish-list'),
  dishDialog: document.querySelector('#dish-dialog'),
  dishForm: document.querySelector('#dish-form'),
  dishDialogTitle: document.querySelector('#dish-dialog-title'),
  dishEditId: document.querySelector('#dish-edit-id'),
  dishId: document.querySelector('#dish-id'),
  dishName: document.querySelector('#dish-name'),
  dishCategory: document.querySelector('#dish-category'),
  dishPrice: document.querySelector('#dish-price'),
  dishTag: document.querySelector('#dish-tag'),
  dishIcon: document.querySelector('#dish-icon'),
  iconPreviewArt: document.querySelector('#icon-preview-art'),
  iconPreviewName: document.querySelector('#icon-preview-name'),
  iconPickerGrid: document.querySelector('#icon-picker-grid'),
  dishSort: document.querySelector('#dish-sort'),
  dishActive: document.querySelector('#dish-active'),
  dishSecret: document.querySelector('#dish-secret'),
  dishDesc: document.querySelector('#dish-desc'),
  dishStory: document.querySelector('#dish-story'),
  dishFormError: document.querySelector('#dish-form-error'),
  catCount: document.querySelector('#cat-count'),
  catSecretCount: document.querySelector('#cat-secret-count'),
  catList: document.querySelector('#cat-list'),
  catLoading: document.querySelector('#cat-loading'),
  catEmpty: document.querySelector('#cat-empty'),
  catError: document.querySelector('#cat-error'),
  newCategoryButton: document.querySelector('#new-category-button'),
  categoryDialog: document.querySelector('#category-dialog'),
  categoryForm: document.querySelector('#category-form'),
  catDialogTitle: document.querySelector('#cat-dialog-title'),
  catEditKey: document.querySelector('#cat-edit-key'),
  catKey: document.querySelector('#cat-key'),
  catLabel: document.querySelector('#cat-label'),
  catSubtitle: document.querySelector('#cat-subtitle'),
  catSort: document.querySelector('#cat-sort'),
  catSecret: document.querySelector('#cat-secret'),
  catFormError: document.querySelector('#cat-form-error'),
  settingsForm: document.querySelector('#settings-form'),
  guestBaseUrl: document.querySelector('#guest-base-url'),
  settingsExample: document.querySelector('#settings-example'),
  settingsError: document.querySelector('#settings-error'),
  settingsSaved: document.querySelector('#settings-saved'),
  qrDialog: document.querySelector('#qr-dialog'),
  qrTitle: document.querySelector('#qr-title'),
  qrImage: document.querySelector('#qr-image'),
  qrUrl: document.querySelector('#qr-url'),
  copyQrUrl: document.querySelector('#copy-qr-url'),
  downloadQr: document.querySelector('#download-qr'),
  toast: document.querySelector('#toast'),
};

let toastTimer = null;
let dishSearchTimer = null;

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
    body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body,
  });

  const isJson = (response.headers.get('content-type') || '').includes('application/json');
  const payload = isJson ? await response.json().catch(() => null) : await response.text();
  if (!response.ok) {
    throw new ApiError(payload?.error || payload?.message || `请求失败 (${response.status})`, response.status);
  }
  return payload;
}

function showToast(message) {
  clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.add('is-visible');
  toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 1800);
}

function showLogin() {
  els.adminView.hidden = true;
  els.loginView.hidden = false;
  queueMicrotask(() => els.passphrase.focus());
}

function showAdmin() {
  els.loginView.hidden = true;
  els.adminView.hidden = false;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);
}

function guestUrl(table) {
  const base = String(state.settings.guest_base_url || '').replace(/\/+$/, '');
  return `${base}/?room=${encodeURIComponent(table.code)}`;
}

function categoryLabel(key) {
  const cat = state.categories.find((c) => c.key === key);
  return cat ? cat.label : key;
}

function fillCategorySelects() {
  const filterHtml = ['<option value="">全部分类</option>']
    .concat(state.categories.map((c) => `<option value="${escapeHtml(c.key)}">${escapeHtml(c.label)}${c.secret ? ' · 隐藏' : ''}</option>`))
    .join('');
  const formHtml = state.categories
    .map((c) => `<option value="${escapeHtml(c.key)}">${escapeHtml(c.label)}${c.secret ? ' · 隐藏' : ''}</option>`)
    .join('');
  const prevFilter = els.dishFilterCategory.dataset.restore || els.dishFilterCategory.value;
  els.dishFilterCategory.innerHTML = filterHtml;
  if ([...els.dishFilterCategory.options].some((o) => o.value === prevFilter)) {
    els.dishFilterCategory.value = prevFilter;
  }
  delete els.dishFilterCategory.dataset.restore;
  els.dishCategory.innerHTML = formHtml || '<option value="">暂无分类</option>';
}

function renderIconThumb(key, size = 40) {
  if (!isValidIcon(key)) return renderIcon('plate', size, key);
  return renderIcon(key, size, key, { variant: size >= 72 ? 'illustration' : 'default' });
}

function setSelectedIcon(key, { focus = false } = {}) {
  const icon = isValidIcon(key) ? key : 'plate';
  els.dishIcon.value = icon;
  if (els.iconPreviewArt) {
    els.iconPreviewArt.innerHTML = renderIconThumb(icon, 88);
  }
  if (els.iconPreviewName) {
    els.iconPreviewName.textContent = icon;
  }
  if (els.iconPickerGrid) {
    let focused = null;
    els.iconPickerGrid.querySelectorAll('.icon-chip').forEach((chip) => {
      const on = chip.dataset.icon === icon;
      chip.classList.toggle('is-selected', on);
      chip.setAttribute('aria-selected', on ? 'true' : 'false');
      chip.tabIndex = on ? 0 : -1;
      if (on) focused = chip;
    });
    if (focus && focused) {
      focused.focus();
      focused.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
}

function fillIconSelect(selected = 'plate') {
  const current = isValidIcon(selected) ? selected : 'plate';
  if (!els.iconPickerGrid) {
    els.dishIcon.value = current;
    return;
  }
  els.iconPickerGrid.innerHTML = ICON_OPTIONS.map(
    (icon) => `
    <button
      type="button"
      class="icon-chip${icon === current ? ' is-selected' : ''}"
      data-icon="${escapeHtml(icon)}"
      role="option"
      aria-selected="${icon === current ? 'true' : 'false'}"
      tabindex="${icon === current ? '0' : '-1'}"
      title="${escapeHtml(icon)}"
    >
      <span class="icon-chip__art">${renderIconThumb(icon, 36)}</span>
      <span class="icon-chip__name">${escapeHtml(icon)}</span>
    </button>`,
  ).join('');
  setSelectedIcon(current);
}

function moveIconSelection(delta) {
  if (!els.iconPickerGrid) return;
  const chips = [...els.iconPickerGrid.querySelectorAll('.icon-chip')];
  if (!chips.length) return;
  const current = els.dishIcon.value || 'plate';
  let idx = chips.findIndex((c) => c.dataset.icon === current);
  if (idx < 0) idx = 0;
  const next = Math.max(0, Math.min(chips.length - 1, idx + delta));
  setSelectedIcon(chips[next].dataset.icon, { focus: true });
}

function onIconPickerKeydown(event) {
  if (!els.iconPickerGrid) return;
  const cols = Math.max(1, Math.floor(els.iconPickerGrid.clientWidth / 86) || 4);
  switch (event.key) {
    case 'ArrowRight':
      event.preventDefault();
      moveIconSelection(1);
      break;
    case 'ArrowLeft':
      event.preventDefault();
      moveIconSelection(-1);
      break;
    case 'ArrowDown':
      event.preventDefault();
      moveIconSelection(cols);
      break;
    case 'ArrowUp':
      event.preventDefault();
      moveIconSelection(-cols);
      break;
    case 'Home':
      event.preventDefault();
      setSelectedIcon(ICON_OPTIONS[0], { focus: true });
      break;
    case 'End':
      event.preventDefault();
      setSelectedIcon(ICON_OPTIONS[ICON_OPTIONS.length - 1], { focus: true });
      break;
    case 'Enter':
    case ' ':
      // 已在选中态，Enter 保持即可
      event.preventDefault();
      break;
    default:
      break;
  }
}

/* ---------- 菜品筛选记忆（sessionStorage） ---------- */
const DISH_FILTER_KEY = 'rustylake.admin.dishFilters';

function loadDishFilters() {
  try {
    return JSON.parse(sessionStorage.getItem(DISH_FILTER_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveDishFilters() {
  try {
    sessionStorage.setItem(
      DISH_FILTER_KEY,
      JSON.stringify({
        category: els.dishFilterCategory?.value || '',
        active: els.dishFilterActive?.value ?? '',
        q: els.dishFilterQ?.value || '',
      }),
    );
  } catch {
    /* ignore */
  }
}

function restoreDishFilters() {
  const saved = loadDishFilters();
  if (!saved || typeof saved !== 'object') return;
  if (els.dishFilterCategory && saved.category != null) {
    // 选项可能尚未填充；先记下，fillCategorySelects 后会尽量保留
    els.dishFilterCategory.dataset.restore = String(saved.category);
    if ([...els.dishFilterCategory.options].some((o) => o.value === saved.category)) {
      els.dishFilterCategory.value = saved.category;
    }
  }
  if (els.dishFilterActive && saved.active != null) {
    els.dishFilterActive.value = String(saved.active);
  }
  if (els.dishFilterQ && saved.q != null) {
    els.dishFilterQ.value = String(saved.q);
  }
}

async function loadSettings() {
  state.settings = await request('/api/admin/settings');
  const base = state.settings.guest_base_url || '';
  els.baseUrlLabel.textContent = base || '未设置';
  els.guestBaseUrl.value = base;
  updateSettingsExample();
}

async function loadTables() {
  els.tableLoading.hidden = false;
  els.tableEmpty.hidden = true;
  els.tableError.hidden = true;
  try {
    state.tables = await request('/api/admin/tables');
    renderTables();
  } catch (error) {
    if (error.status === 401) return showLogin();
    els.tableError.textContent = error.message;
    els.tableError.hidden = false;
  } finally {
    els.tableLoading.hidden = true;
  }
}

function renderTables() {
  els.tableCount.textContent = String(state.tables.length);
  els.activeCount.textContent = String(state.tables.filter((table) => table.active).length);
  els.tableEmpty.hidden = state.tables.length > 0;

  els.tableList.innerHTML = state.tables.map((table) => `
    <article class="table-row${table.active ? '' : ' is-inactive'}" data-table-id="${table.id}">
      <div class="table-code">${escapeHtml(table.code)}</div>
      <div class="table-label">${escapeHtml(table.label || '未填写说明')}</div>
      <div class="table-seats">${table.seats} 座</div>
      <div class="status${table.active ? '' : ' status--off'}">${table.active ? '启用' : '停用'}</div>
      <div class="row-actions">
        <button class="row-button" type="button" data-action="qr">二维码</button>
        <button class="row-button" type="button" data-action="edit">编辑</button>
        <button class="row-button" type="button" data-action="toggle">${table.active ? '停用' : '启用'}</button>
        <button class="row-button row-button--danger" type="button" data-action="delete">删除</button>
      </div>
    </article>
  `).join('');
}

function openTableDialog(table = null) {
  els.tableFormError.textContent = '';
  els.dialogTitle.textContent = table ? '编辑桌位' : '新建桌位';
  els.tableId.value = table?.id || '';
  els.tableCode.value = table?.code || '';
  els.tableLabel.value = table?.label || '';
  els.tableSeats.value = String(table?.seats || 2);
  els.tableDialog.showModal();
  queueMicrotask(() => els.tableCode.focus());
}

function closeTableDialog() {
  els.tableDialog.close();
}

async function saveTable(event) {
  event.preventDefault();
  const id = els.tableId.value;
  const body = {
    code: els.tableCode.value.trim(),
    label: els.tableLabel.value.trim(),
    seats: Number(els.tableSeats.value),
  };
  els.tableFormError.textContent = '';

  try {
    if (id) {
      await request(`/api/admin/tables/${id}`, { method: 'PATCH', body });
      showToast(`桌位 ${body.code} 已更新`);
    } else {
      await request('/api/admin/tables', { method: 'POST', body });
      showToast(`桌位 ${body.code} 已创建`);
    }
    closeTableDialog();
    await loadTables();
  } catch (error) {
    els.tableFormError.textContent = error.message;
  }
}

async function handleTableAction(event) {
  const button = event.target.closest('[data-action]');
  const row = event.target.closest('[data-table-id]');
  if (!button || !row) return;
  const table = state.tables.find((item) => item.id === Number(row.dataset.tableId));
  if (!table) return;

  const action = button.dataset.action;
  if (action === 'edit') return openTableDialog(table);
  if (action === 'qr') return openQrDialog(table);

  button.disabled = true;
  try {
    if (action === 'toggle') {
      await request(`/api/admin/tables/${table.id}`, {
        method: 'PATCH',
        body: { is_active: !table.active },
      });
      showToast(`桌位 ${table.code} 已${table.active ? '停用' : '启用'}`);
    } else if (action === 'delete') {
      if (!window.confirm(`确定删除桌位 ${table.code} 吗？已印出的二维码将失效。`)) return;
      await request(`/api/admin/tables/${table.id}`, { method: 'DELETE' });
      showToast(`桌位 ${table.code} 已删除`);
    }
    await loadTables();
  } catch (error) {
    showToast(error.message);
  } finally {
    button.disabled = false;
  }
}

function openQrDialog(table) {
  state.currentQrTable = table;
  const url = guestUrl(table);
  const qrApiUrl = `/api/admin/tables/${table.id}/qr`;
  els.qrTitle.textContent = `桌位 ${table.code}`;
  els.qrUrl.textContent = url;
  els.qrImage.src = `${qrApiUrl}?t=${Date.now()}`;
  els.downloadQr.href = `${qrApiUrl}?download=1`;
  els.downloadQr.download = `rustylake-table-${table.code}.svg`;
  els.qrDialog.showModal();
}

/** 带 cookie 下载二进制（ZIP 等），不能直接用 <a href> 丢鉴权 */
async function downloadAuthed(path, fallbackName) {
  const response = await fetch(path, { credentials: 'same-origin' });
  if (!response.ok) {
    let msg = `下载失败 (${response.status})`;
    try {
      const payload = await response.json();
      if (payload?.error) msg = payload.error;
    } catch {
      /* ignore */
    }
    throw new ApiError(msg, response.status);
  }
  const blob = await response.blob();
  const cd = response.headers.get('content-disposition') || '';
  const match = cd.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1] || fallbackName;
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
  return response.headers.get('x-qr-count');
}

async function exportQrZip() {
  const active = state.tables.filter((t) => t.active).length;
  if (!state.tables.length) {
    showToast('请先新建桌位');
    return;
  }
  if (!state.settings.guest_base_url) {
    showToast('请先在「扫码设置」填写住客点餐地址');
    return;
  }
  if (!active) {
    showToast('没有启用中的桌位可导出');
    return;
  }
  els.exportQrZip.disabled = true;
  try {
    const count = await downloadAuthed(
      '/api/admin/tables/qr.zip?active=1',
      `rustylake-table-qr.zip`,
    );
    showToast(`已导出 ${count || active} 张二维码`);
  } catch (error) {
    if (error.status === 401) return showLogin();
    showToast(error.message);
  } finally {
    els.exportQrZip.disabled = false;
  }
}

function openPrintPage() {
  const active = state.tables.filter((t) => t.active).length;
  if (!state.tables.length) {
    showToast('请先新建桌位');
    return;
  }
  if (!state.settings.guest_base_url) {
    showToast('请先在「扫码设置」填写住客点餐地址');
    return;
  }
  if (!active) {
    showToast('没有启用中的桌位可打印');
    return;
  }
  // 同域 cookie 自动带上；新开标签打开打印页
  window.open('/api/admin/tables/qr-print?active=1', '_blank', 'noopener');
}

/* ---------- 菜品 ---------- */

async function loadDishes() {
  els.dishLoading.hidden = false;
  els.dishEmpty.hidden = true;
  els.dishError.hidden = true;
  try {
    if (!state.categories.length) await loadCategories();
    // 恢复 session 中的筛选（分类 options 已就绪）
    if (els.dishFilterCategory?.dataset.restore) {
      const v = els.dishFilterCategory.dataset.restore;
      if ([...els.dishFilterCategory.options].some((o) => o.value === v)) {
        els.dishFilterCategory.value = v;
      }
      delete els.dishFilterCategory.dataset.restore;
    }
    const params = new URLSearchParams();
    if (els.dishFilterCategory.value) params.set('category', els.dishFilterCategory.value);
    if (els.dishFilterActive.value !== '') params.set('active', els.dishFilterActive.value);
    const q = els.dishFilterQ.value.trim();
    if (q) params.set('q', q);
    const qs = params.toString();
    state.dishes = await request('/api/admin/dishes' + (qs ? `?${qs}` : ''));
    renderDishes();
    saveDishFilters();
  } catch (error) {
    if (error.status === 401) return showLogin();
    els.dishError.textContent = error.message;
    els.dishError.hidden = false;
  } finally {
    els.dishLoading.hidden = true;
  }
}

function renderDishes() {
  const allActive = state.dishes.filter((d) => d.active).length;
  els.dishCount.textContent = String(state.dishes.length);
  els.dishActiveCount.textContent = String(allActive);
  els.dishOffCount.textContent = String(state.dishes.length - allActive);
  els.dishEmpty.hidden = state.dishes.length > 0;

  els.dishList.innerHTML = state.dishes.map((dish) => `
    <article class="dish-row${dish.active ? '' : ' is-inactive'}" data-dish-id="${escapeHtml(dish.id)}">
      <div class="dish-thumb" title="${escapeHtml(dish.icon || 'plate')}" aria-hidden="true">
        ${renderIconThumb(dish.icon || 'plate', 44)}
      </div>
      <div class="dish-main">
        <div class="dish-name">${escapeHtml(dish.name)}</div>
        <div class="dish-meta">
          <code>${escapeHtml(dish.id)}</code>
          <span>${escapeHtml(categoryLabel(dish.category))}</span>
          <span>¥${dish.price}</span>
          <span class="dish-icon-label">${escapeHtml(dish.icon || 'plate')}</span>
          ${dish.tag ? `<span class="dish-tag">${escapeHtml(dish.tag)}</span>` : ''}
          ${dish.secret ? '<span class="status status--secret">隐藏</span>' : ''}
        </div>
        <p class="dish-desc">${escapeHtml(dish.desc || '')}</p>
      </div>
      <div class="status${dish.active ? '' : ' status--off'}">${dish.active ? '在售' : '下架'}</div>
      <div class="row-actions">
        <button class="row-button" type="button" data-action="edit">编辑</button>
        <button class="row-button" type="button" data-action="toggle">${dish.active ? '下架' : '上架'}</button>
        <button class="row-button row-button--danger" type="button" data-action="delete">删除</button>
      </div>
    </article>
  `).join('');
}

function openDishDialog(dish = null) {
  els.dishFormError.textContent = '';
  els.dishDialogTitle.textContent = dish ? '编辑菜品' : '新建菜品';
  els.dishEditId.value = dish?.id || '';
  els.dishId.value = dish?.id || '';
  els.dishId.disabled = !!dish;
  els.dishName.value = dish?.name || '';
  fillCategorySelects();
  els.dishCategory.value = dish?.category || state.categories[0]?.key || '';
  els.dishPrice.value = String(dish?.price ?? 68);
  els.dishTag.value = dish?.tag || '';
  fillIconSelect(dish?.icon || 'plate');
  els.dishSort.value = String(dish?.sortOrder ?? 0);
  els.dishActive.checked = dish ? !!dish.active : true;
  els.dishSecret.checked = dish ? !!dish.secret : false;
  els.dishDesc.value = dish?.desc || '';
  els.dishStory.value = dish?.story || '';
  els.dishDialog.showModal();
  queueMicrotask(() => (dish ? els.dishName : els.dishId).focus());
}

function closeDishDialog() {
  els.dishDialog.close();
}

function collectDishBody(isEdit) {
  const body = {
    name: els.dishName.value.trim(),
    category: els.dishCategory.value,
    price: Number(els.dishPrice.value),
    tag: els.dishTag.value.trim(),
    icon: els.dishIcon.value,
    sort_order: Number(els.dishSort.value) || 0,
    is_active: els.dishActive.checked,
    is_secret: els.dishSecret.checked,
    desc: els.dishDesc.value.trim(),
    story: els.dishStory.value.trim(),
  };
  if (!isEdit) {
    const id = els.dishId.value.trim();
    if (id) body.id = id;
  }
  return body;
}

async function saveDish(event) {
  event.preventDefault();
  const editId = els.dishEditId.value;
  const body = collectDishBody(!!editId);
  els.dishFormError.textContent = '';
  try {
    if (editId) {
      await request(`/api/admin/dishes/${encodeURIComponent(editId)}`, { method: 'PATCH', body });
      showToast(`菜品「${body.name}」已更新`);
    } else {
      await request('/api/admin/dishes', { method: 'POST', body });
      showToast(`菜品「${body.name}」已创建`);
    }
    closeDishDialog();
    await loadDishes();
  } catch (error) {
    els.dishFormError.textContent = error.message;
  }
}

async function handleDishAction(event) {
  const button = event.target.closest('[data-action]');
  const row = event.target.closest('[data-dish-id]');
  if (!button || !row) return;
  const dish = state.dishes.find((item) => item.id === row.dataset.dishId);
  if (!dish) return;

  const action = button.dataset.action;
  if (action === 'edit') return openDishDialog(dish);

  button.disabled = true;
  try {
    if (action === 'toggle') {
      await request(`/api/admin/dishes/${encodeURIComponent(dish.id)}`, {
        method: 'PATCH',
        body: { is_active: !dish.active },
      });
      showToast(`「${dish.name}」已${dish.active ? '下架' : '上架'}`);
    } else if (action === 'delete') {
      if (!window.confirm(`确定删除「${dish.name}」吗？历史订单中的快照仍会保留。`)) return;
      await request(`/api/admin/dishes/${encodeURIComponent(dish.id)}`, { method: 'DELETE' });
      showToast(`「${dish.name}」已删除`);
    }
    await loadDishes();
  } catch (error) {
    showToast(error.message);
  } finally {
    button.disabled = false;
  }
}

function switchView(name) {
  state.currentView = name;
  els.tablesPanel.hidden = name !== 'tables';
  els.dishesPanel.hidden = name !== 'dishes';
  els.categoriesPanel.hidden = name !== 'categories';
  els.settingsPanel.hidden = name !== 'settings';
  els.tabs.forEach((tab) => tab.classList.toggle('is-active', tab.dataset.view === name));
  if (name === 'dishes' && !state.dishes.length) {
    loadDishes();
  }
  if (name === 'categories') {
    loadCategories();
  }
}

/* ---------- 分类管理 ---------- */

/** 拉取分类：同步菜品筛选下拉 + 分类面板列表 */
async function loadCategories() {
  if (els.catLoading) els.catLoading.hidden = false;
  if (els.catEmpty) els.catEmpty.hidden = true;
  if (els.catError) els.catError.hidden = true;
  try {
    state.categories = await request('/api/admin/categories');
    fillCategorySelects();
    if (els.catList) renderCategories();
  } catch (error) {
    if (error.status === 401) return showLogin();
    if (els.catError) {
      els.catError.textContent = error.message;
      els.catError.hidden = false;
    }
    throw error;
  } finally {
    if (els.catLoading) els.catLoading.hidden = true;
  }
}

function renderCategories() {
  els.catCount.textContent = String(state.categories.length);
  els.catSecretCount.textContent = String(state.categories.filter((c) => c.secret).length);
  els.catEmpty.hidden = state.categories.length > 0;

  els.catList.innerHTML = state.categories
    .map(
      (cat) => `
    <article class="cat-row${cat.secret ? ' is-secret' : ''}" data-cat-key="${escapeHtml(cat.key)}" draggable="true">
      <span class="cat-drag" aria-hidden="true" title="拖动排序">⠿</span>
      <div class="cat-main">
        <div class="cat-name">
          ${escapeHtml(cat.label)}
          ${cat.secret ? '<span class="status status--secret">隐藏</span>' : ''}
        </div>
        <div class="cat-meta">
          <code>${escapeHtml(cat.key)}</code>
          ${cat.subtitle ? `<span>${escapeHtml(cat.subtitle)}</span>` : ''}
          <span>${cat.dishCount ?? 0} 道菜</span>
          <span class="cat-order">排序 ${cat.sortOrder}</span>
        </div>
      </div>
      <div class="row-actions">
        <button class="row-button" type="button" data-action="up" title="上移">↑</button>
        <button class="row-button" type="button" data-action="down" title="下移">↓</button>
        <button class="row-button" type="button" data-action="edit">编辑</button>
        <button class="row-button row-button--danger" type="button" data-action="delete">删除</button>
      </div>
    </article>`,
    )
    .join('');
}

function openCategoryDialog(cat = null) {
  els.catFormError.textContent = '';
  els.catDialogTitle.textContent = cat ? '编辑分类' : '新建分类';
  els.catEditKey.value = cat?.key || '';
  els.catKey.value = cat?.key || '';
  els.catKey.disabled = !!cat;
  els.catLabel.value = cat?.label || '';
  els.catSubtitle.value = cat?.subtitle || '';
  els.catSort.value = String(cat?.sortOrder ?? 0);
  els.catSecret.checked = cat ? !!cat.secret : false;
  els.categoryDialog.showModal();
  queueMicrotask(() => (cat ? els.catLabel : els.catKey).focus());
}

function closeCategoryDialog() {
  els.categoryDialog.close();
}

async function saveCategory(event) {
  event.preventDefault();
  const editKey = els.catEditKey.value;
  const body = {
    label: els.catLabel.value.trim(),
    subtitle: els.catSubtitle.value.trim(),
    sort_order: Number(els.catSort.value) || 0,
    is_secret: els.catSecret.checked,
  };
  if (!editKey) {
    const key = els.catKey.value.trim();
    if (key) body.key = key;
  }
  els.catFormError.textContent = '';
  try {
    if (editKey) {
      await request(`/api/admin/categories/${encodeURIComponent(editKey)}`, { method: 'PATCH', body });
      showToast(`分类「${body.label}」已更新`);
    } else {
      await request('/api/admin/categories', { method: 'POST', body });
      showToast(`分类「${body.label}」已创建`);
    }
    closeCategoryDialog();
    await loadCategories();
  } catch (error) {
    els.catFormError.textContent = error.message;
  }
}

async function handleCategoryAction(event) {
  const button = event.target.closest('[data-action]');
  const row = event.target.closest('[data-cat-key]');
  if (!button || !row) return;
  const key = row.dataset.catKey;
  const idx = state.categories.findIndex((c) => c.key === key);
  if (idx < 0) return;
  const cat = state.categories[idx];
  const action = button.dataset.action;

  if (action === 'edit') return openCategoryDialog(cat);

  if (action === 'up' || action === 'down') {
    const target = action === 'up' ? idx - 1 : idx + 1;
    if (target < 0 || target >= state.categories.length) return;
    const keys = state.categories.map((c) => c.key);
    [keys[idx], keys[target]] = [keys[target], keys[idx]];
    await reorderCategories(keys);
    return;
  }

  button.disabled = true;
  try {
    if (action === 'delete') {
      if (!window.confirm(`确定删除分类「${cat.label}」吗？`)) return;
      await request(`/api/admin/categories/${encodeURIComponent(key)}`, { method: 'DELETE' });
      showToast(`分类「${cat.label}」已删除`);
    }
    await loadCategories();
  } catch (error) {
    showToast(error.message);
  } finally {
    button.disabled = false;
  }
}

async function reorderCategories(keys) {
  if (state.catReordering) return;
  state.catReordering = true;
  try {
    state.categories = await request('/api/admin/categories/reorder', {
      method: 'POST',
      body: { keys },
    });
    renderCategories();
  } catch (error) {
    if (error.status === 401) return showLogin();
    showToast(error.message);
    await loadCategories();
  } finally {
    state.catReordering = false;
  }
}

function handleCategoryDragStart(event) {
  const row = event.target.closest('[data-cat-key]');
  if (!row) return;
  state.catDraggedKey = row.dataset.catKey;
  row.classList.add('is-dragging');
  event.dataTransfer.effectAllowed = 'move';
}
function handleCategoryDragOver(event) {
  const row = event.target.closest('[data-cat-key]');
  if (!row) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  row.classList.add('is-drop-target');
}
function handleCategoryDragLeave(event) {
  const row = event.target.closest('[data-cat-key]');
  if (row) row.classList.remove('is-drop-target');
}
async function handleCategoryDrop(event) {
  const row = event.target.closest('[data-cat-key]');
  if (!row || !state.catDraggedKey) return;
  event.preventDefault();
  row.classList.remove('is-drop-target');
  const fromKey = state.catDraggedKey;
  const toKey = row.dataset.catKey;
  state.catDraggedKey = null;
  if (fromKey === toKey) return;
  const keys = state.categories.map((c) => c.key);
  const from = keys.indexOf(fromKey);
  const to = keys.indexOf(toKey);
  if (from < 0 || to < 0) return;
  keys.splice(from, 1);
  keys.splice(to, 0, fromKey);
  await reorderCategories(keys);
}
function handleCategoryDragEnd(event) {
  const row = event.target.closest('[data-cat-key]');
  if (row) row.classList.remove('is-dragging');
  state.catDraggedKey = null;
  document.querySelectorAll('.cat-row.is-drop-target').forEach((r) => r.classList.remove('is-drop-target'));
}

function updateSettingsExample() {
  const base = els.guestBaseUrl.value.trim().replace(/\/+$/, '');
  els.settingsExample.textContent = base ? `示例：${base}/?room=207` : '';
}

async function saveSettings(event) {
  event.preventDefault();
  els.settingsError.textContent = '';
  els.settingsSaved.hidden = true;
  try {
    state.settings = await request('/api/admin/settings', {
      method: 'PATCH',
      body: { guest_base_url: els.guestBaseUrl.value.trim() },
    });
    els.guestBaseUrl.value = state.settings.guest_base_url;
    els.baseUrlLabel.textContent = state.settings.guest_base_url;
    updateSettingsExample();
    els.settingsSaved.hidden = false;
    setTimeout(() => { els.settingsSaved.hidden = true; }, 1500);
  } catch (error) {
    els.settingsError.textContent = error.message;
  }
}

async function loadAdminData() {
  await Promise.all([loadSettings(), loadTables(), loadCategories()]);
}

async function login(event) {
  event.preventDefault();
  els.loginError.textContent = '';
  const submit = els.loginForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    await request('/api/kitchen/login', {
      method: 'POST',
      body: { passphrase: els.passphrase.value },
    });
    els.passphrase.value = '';
    showAdmin();
    await loadAdminData();
  } catch (error) {
    els.loginError.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
}

async function logout() {
  await request('/api/kitchen/logout', { method: 'POST' }).catch(() => null);
  state.tables = [];
  state.dishes = [];
  state.categories = [];
  state.settings = { guest_base_url: '' };
  state.currentQrTable = null;
  showLogin();
}

async function boot() {
  fillIconSelect('plate');
  try {
    const health = await request('/api/health');
    els.kitchenLink.href = health.serveStatic
      ? '/kitchen/'
      : `${window.location.protocol}//${window.location.hostname}:5174/`;

    const session = await request('/api/kitchen/session');
    if (!session.authed) return showLogin();
    showAdmin();
    await loadAdminData();
  } catch {
    showLogin();
  }
}

els.loginForm.addEventListener('submit', login);
els.logoutButton.addEventListener('click', logout);
els.newTableButton.addEventListener('click', () => openTableDialog());
els.exportQrZip.addEventListener('click', exportQrZip);
els.printQr.addEventListener('click', openPrintPage);
els.tableForm.addEventListener('submit', saveTable);
els.tableList.addEventListener('click', handleTableAction);
els.tabs.forEach((tab) => tab.addEventListener('click', () => switchView(tab.dataset.view)));
els.settingsForm.addEventListener('submit', saveSettings);
els.guestBaseUrl.addEventListener('input', updateSettingsExample);
document.querySelectorAll('[data-close-dialog]').forEach((button) => button.addEventListener('click', closeTableDialog));
document.querySelectorAll('[data-close-qr]').forEach((button) => button.addEventListener('click', () => els.qrDialog.close()));
document.querySelectorAll('[data-close-dish]').forEach((button) => button.addEventListener('click', closeDishDialog));
els.newDishButton.addEventListener('click', () => openDishDialog());
els.dishForm.addEventListener('submit', saveDish);
els.dishList.addEventListener('click', handleDishAction);
if (els.iconPickerGrid) {
  els.iconPickerGrid.addEventListener('click', (event) => {
    const chip = event.target.closest('.icon-chip');
    if (!chip) return;
    setSelectedIcon(chip.dataset.icon || 'plate', { focus: true });
  });
  els.iconPickerGrid.addEventListener('keydown', onIconPickerKeydown);
}
// 先恢复筛选再绑事件，避免 restore 触发多余请求
restoreDishFilters();
els.dishFilterCategory.addEventListener('change', () => {
  saveDishFilters();
  loadDishes();
});
els.dishFilterActive.addEventListener('change', () => {
  saveDishFilters();
  loadDishes();
});
els.dishFilterQ.addEventListener('input', () => {
  clearTimeout(dishSearchTimer);
  dishSearchTimer = setTimeout(() => {
    saveDishFilters();
    loadDishes();
  }, 250);
});

els.newCategoryButton.addEventListener('click', () => openCategoryDialog());
els.categoryForm.addEventListener('submit', saveCategory);
els.catList.addEventListener('click', handleCategoryAction);
document.querySelectorAll('[data-close-cat]').forEach((button) => button.addEventListener('click', closeCategoryDialog));
els.catList.addEventListener('dragstart', handleCategoryDragStart);
els.catList.addEventListener('dragover', handleCategoryDragOver);
els.catList.addEventListener('dragleave', handleCategoryDragLeave);
els.catList.addEventListener('drop', handleCategoryDrop);
els.catList.addEventListener('dragend', handleCategoryDragEnd);

els.copyQrUrl.addEventListener('click', async () => {
  if (!state.currentQrTable) return;
  try {
    await navigator.clipboard.writeText(guestUrl(state.currentQrTable));
    showToast('扫码链接已复制');
  } catch {
    showToast('浏览器未允许复制，请手动选择链接');
  }
});

boot();
