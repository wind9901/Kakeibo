'use strict';
/* =========================================================
 * AI 記帳 v2 — 手機端（PWA，可離線）
 * 資料先存在手機 IndexedDB，連線時同步到 Google 試算表。
 * ========================================================= */

// ---------- 圖示 ----------
const ICONS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  plus: 'M12 5v14M5 12h14',
  chart: 'M3 3v18h18M7.5 16v-5M12 16V8M16.5 16v-8',
  sparkles: 'M12 3l1.9 4.6 4.6 1.9-4.6 1.9L12 16l-1.9-4.6-4.6-1.9 4.6-1.9zM19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z',
  camera: 'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  pencil: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  cash: 'M3 7h18v10H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6.5 10v4M17.5 10v4',
  card: 'M3 6h18v12H3zM3 10h18M7 15h4',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',
  copy: 'M9 4h6v3H9zM9 5.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6.5a1 1 0 0 0-1-1h-3M9 12h6M9 16h4',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  cloudOff: 'M3 3l18 18M8.5 6.6A6 6 0 0 1 18 11h.5a3.5 3.5 0 0 1 2.2 6.2M16 19H7a4 4 0 0 1-1.9-7.5',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  chevL: 'M15 18l-6-6 6-6', chevR: 'M9 6l6 6-6 6',
  x: 'M6 6l12 12M18 6 6 18',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  palette: 'M12 21a9 9 0 1 1 9-9c0 2.2-1.8 3-3.5 3H16a2 2 0 0 0-1.5 3.3A1.6 1.6 0 0 1 12 21zM7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01M17 11h.01',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  check: 'M5 12l5 5L20 7',
  store: 'M4 10v10h16V10M3 4h18l-1 6H4zM9 20v-6h6v6',
  car: 'M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5 17H3v-4l2.2-5.2A1.5 1.5 0 0 1 6.6 7h10.8a1.5 1.5 0 0 1 1.4.8L21 13v4h-2M9 17h6M3 13h18',
  // 分類・帳戶・功能（統一極簡線條）
  utensils: 'M5 3v5a2 2 0 0 0 4 0V3M7 3v18M17 21V3c-1.9 1.2-3 3.8-3 7v4h3',
  cart: 'M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 8H6M9 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM17 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  bottle: 'M10 3h4M10 3v3L8 9v11a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V9l-2-3V3M8 13h8',
  train: 'M7 3h10a2 2 0 0 1 2 2v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2zM5 10h14M8.5 13.5h.01M15.5 13.5h.01M8 17l-2 4M16 17l2 4',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
  mobile: 'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
  shirt: 'M8 3 3 6l2 5 2-1v11h10V10l2 1 2-5-5-3a3 3 0 0 1-8 0z',
  medical: 'M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z',
  film: 'M4 4h16v16H4zM8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4',
  book: 'M4 19V5a2 2 0 0 1 2-2h14v14H6a2 2 0 0 0-2 2zm0 0a2 2 0 0 0 2 2h14M8 7h8',
  gift: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7c-1-2.5-2.5-4-4-3.5S6.5 7 12 7zm0 0c1-2.5 2.5-4 4-3.5S17.5 7 12 7z',
  repeat: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
  plane: 'M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z',
  sofa: 'M5 11V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4M3 18v-5a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5zM5 18v2M19 18v2',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
  box: 'M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9',
  briefcase: 'M3 8h18v12H3zM8 8V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3M3 13h18',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  laptop: 'M5 5h14v10H5zM2 19h20',
  trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  undo: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  luggage: 'M6 7h12v13H6zM9 7V4h6v3M10 11v5M14 11v5M8 20v1M16 20v1',
  wallet: 'M4 7a2 2 0 0 1 2-2h11v2M4 7v11a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1zM15.5 13.5h1',
  atm: 'M3 4h18v6H3zM7 10v10h10V10M12 12.5v5M10 15.5l2 2 2-2',
  bank: 'M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18M12 3l9 5H3z',
  transfer: 'M4 8h15l-3-3M20 16H5l3 3',
  exchange: 'M16 3l4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16',
  ticket: 'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM14 6v2M14 11v2M14 16v2',
  tag: 'M3 3h8l10 10-8 8L3 11zM7.5 7.5h.01',
  fuel: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3',
  road: 'M5 21 9 3M19 21 15 3M12 5v2M12 11v2M12 17v2',
  parking: 'M5 3h14v18H5zM10 17V7h3a3 3 0 0 1 0 6h-3',
  wrench: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z',
  drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  inbox: 'M3 13h5l1.5 3h5l1.5-3h5M5.5 5h13L21 13v6H3v-6z',
  calendar: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  image: 'M4 4h16v16H4zM4 16l5-5 4 4 2-2 5 5M15 8.5h.01',
  nfc: 'M7 8.5a5 5 0 0 1 0 7M11 6a9 9 0 0 1 0 12M15 3.5a13 13 0 0 1 0 17',
  doc: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',
  download: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  cloud: 'M7 19a5 5 0 0 1-.5-9.98A6 6 0 0 1 18 10h.5a4.5 4.5 0 0 1 0 9z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5h.01',
  history: 'M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5M3.5 3.5v5h5M12 7.5V12l3 2',
  archive: 'M3.5 4.5h17v4h-17zM5 8.5v11h14v-11M10 12.5h4',
  arrowUp: 'M12 19V5M6 11l6-6 6 6',
  arrowDown: 'M12 5v14M6 13l6 6 6-6',
  ban: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
  alert: 'M12 3.5 2.5 20h19zM12 10v4.5M12 17.5h.01',
  okCircle: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6',
  xCircle: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9l6 6M15 9l-6 6',
  plusCircle: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v8M8 12h8',
  bag: 'M5 7h14l-1 14H6zM9 7a3 3 0 0 1 6 0',
  heart: 'M12 20s-8-4.6-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.4 12 20 12 20z',
  paw: 'M12 20c-3 0-5-1.5-5-3.5S9.5 12 12 12s5 2.5 5 4.5-2 3.5-5 3.5zM6 10.5h.01M9.5 7h.01M14.5 7h.01M18 10.5h.01',
  baby: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM9.5 12h.01M14.5 12h.01M10 15.5a3 3 0 0 0 4 0M12 5c0-1.5 1-2 2-2',
  cup: 'M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2M12 3v2',
  dumbbell: 'M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  scissors: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.1 7.9 20 20M8.1 16.1 20 4',
  wifi: 'M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0M12 19.5h.01',
  pkg: 'M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9M7.5 5.2l9 4.6',
};
const icon = (n, cls) => `<svg class="i${cls ? ' ' + cls : ''}" viewBox="0 0 24 24"><path d="${ICONS[n] || ICONS.tag}"/></svg>`;
/** 舊資料裡的 emoji 圖示 → 線條圖示名稱 */
const EMO = {
  '🍜': 'utensils', '🍱': 'utensils', '🍽': 'utensils', '🍔': 'utensils', '🍣': 'utensils', '🍰': 'cup', '☕': 'cup', '🍺': 'cup', '🛒': 'cart', '🧴': 'bottle', '🧻': 'bottle',
  '🚃': 'train', '🚇': 'train', '🚌': 'train', '🚕': 'car', '🏠': 'home', '💡': 'bulb', '📱': 'mobile', '☎': 'phone', '👕': 'shirt', '👗': 'shirt', '💄': 'scissors', '💇': 'scissors',
  '💊': 'medical', '🏥': 'medical', '🎬': 'film', '🎮': 'film', '🎵': 'music', '📚': 'book', '✏': 'pencil', '🎁': 'gift', '🔁': 'repeat', '✈': 'plane', '🛋': 'sofa',
  '🧾': 'receipt', '🚗': 'car', '📦': 'box', '💼': 'briefcase', '🎉': 'star', '⭐': 'star', '💻': 'laptop', '📈': 'trend', '↩': 'undo', '🪙': 'coin', '🧳': 'luggage',
  '💰': 'wallet', '👛': 'wallet', '🏧': 'atm', '🏦': 'bank', '🔄': 'transfer', '↔': 'transfer', '💳': 'card', '📲': 'nfc', '💱': 'exchange', '💴': 'cash', '💵': 'cash',
  '🎟': 'ticket', '🏷': 'tag', '⛽': 'fuel', '🛣': 'road', '🅿': 'parking', '🔧': 'wrench', '🧽': 'drop', '🛡': 'shield', '🐶': 'paw', '🐱': 'paw', '👶': 'baby', '🏋': 'dumbbell',
  '❤': 'heart', '💪': 'dumbbell', '📶': 'wifi', '🛍': 'bag', '📄': 'doc', '📑': 'doc',
};
/** 任何圖示值（線條名稱或舊 emoji）→ 線條圖示名稱 */
const glyphName = (x, fb) => { x = String(x || '').replace(/[\ufe0f\u200d]/g, '').trim(); return ICONS[x] ? x : EMO[x] || EMO[[...x][0]] || fb || 'tag'; };
const glyph = (x, cls, fb) => icon(glyphName(x, fb), cls);
/** 新增分類時可選的圖示 */
const PICK_ICONS = ['utensils', 'cup', 'cart', 'bottle', 'train', 'car', 'home', 'bulb', 'mobile', 'wifi', 'shirt', 'scissors', 'medical', 'heart', 'film', 'music', 'book', 'gift', 'repeat', 'plane', 'sofa', 'receipt', 'dumbbell', 'paw', 'baby', 'bag', 'briefcase', 'laptop', 'trend', 'coin', 'wallet', 'star', 'box', 'tag'];
const iconPicker = (id, cur) => `<div class="ipick" id="${id}" data-v="${cur || 'tag'}">${PICK_ICONS.map(n => `<button type="button" data-pk="${n}" class="${n === (cur || 'tag') ? 'on' : ''}">${icon(n)}</button>`).join('')}</div>`;
function bindPicker(root) { $$('.ipick', root).forEach(p => p.onclick = e => { const b = e.target.closest('[data-pk]'); if (!b) return; p.dataset.v = b.dataset.pk; $$('[data-pk]', p).forEach(x => x.classList.toggle('on', x === b)); }); }
function hydrate(root) {
  (root || document).querySelectorAll('[data-icon]').forEach(el => {
    if (el._i) return; el._i = 1; el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
  });
}

// ---------- 預設資料（與伺服器相同，離線首次使用也能記帳）----------
const DEFAULT_ACCOUNTS = [
  { name: '現金', type: '現金', currency: 'JPY', initial: 0 }, { name: '銀行帳戶', type: '銀行', currency: 'JPY', initial: 0 },
  { name: '信用卡', type: '信用卡', currency: 'JPY', initial: 0 }, { name: 'Suica/PayPay', type: '電子錢包', currency: 'JPY', initial: 0 },
  { name: '台幣現金', type: '現金', currency: 'TWD', initial: 0 },
];
const DC = (s, t) => s.split(' ').map(x => { const [name, icon] = x.split(':'); return { name, icon }; });
const DEFAULT_CATS = {
  '支出': DC('餐飲:utensils 食材/超市:cart 日用品:bottle 交通:train 居住:home 水電瓦斯:bulb 通訊:mobile 服飾美容:shirt 醫療保健:medical 娛樂:film 教育:book 交際:gift 訂閱服務:repeat 旅行:plane 家具家電:sofa 稅金保險:receipt 汽車:car ふるさと納税:heart 其他:box'),
  '收入': DC('薪資:briefcase 獎金:star 副業:laptop 利息/投資:trend 退款:undo 點數回饋:coin 出差報銷:luggage 其他收入:wallet'),
  '振替': DC('提款:atm 存款:bank 帳戶互轉:transfer 信用卡繳費:card 儲值:wallet 換匯:exchange 其他振替:transfer'),
};
const TRANSFER_PRESETS = {
  '提款': ['銀行', '現金', '從銀行領現金'], '存款': ['現金', '銀行', '把現金存進銀行'],
  '信用卡繳費': ['銀行', '信用卡', '從銀行扣款繳卡費，信用卡未繳金額會減少'], '儲值': ['銀行', '電子錢包', '儲值 Suica / PayPay 等電子錢包'],
  '帳戶互轉': [null, null, '兩個帳戶之間轉帳'], '換匯': ['銀行', null, '日圓 ⇄ 台幣換匯，請填實際換到的金額'],
};

// ---------- 小工具 ----------
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toLocaleDateString('sv-SE');
const pad = n => String(n).padStart(2, '0');
function addDays(ymd, n) { const d = new Date(ymd + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); }
function addMonths(ym, n) { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
function monthEnd(ym) { const [y, m] = ym.split('-').map(Number); return ym + '-' + pad(new Date(y, m, 0).getDate()); }
const monthLabel = ym => `${ym.slice(0, 4)}年${Number(ym.slice(5))}月`;
// ---- 每月記帳區間（起始日可自訂，> 15 時以結束月份命名）----
const monthStartDay = () => Math.min(28, Math.max(1, Number(S.prefs.monthStart) || 1));
// 日本國定假日（含振替休日、國民の休日）＋銀行休業日 12/31～1/3
const _hol = {};
function jpHolidays(y) {
  if (_hol[y]) return _hol[y];
  const h = new Set(), d = (m, dd) => y + '-' + pad(m) + '-' + pad(dd);
  const nthMon = (m, n) => { const f = new Date(y, m - 1, 1).getDay(); return 1 + ((8 - f) % 7) + (n - 1) * 7; };
  const k = Math.floor((y - 1980) / 4);
  [d(1, 1), d(1, nthMon(1, 2)), d(2, 11), d(2, 23), d(3, Math.floor(20.8431 + 0.242194 * (y - 1980)) - k), d(4, 29), d(5, 3), d(5, 4), d(5, 5),
    d(7, nthMon(7, 3)), d(8, 11), d(9, nthMon(9, 3)), d(9, Math.floor(23.2488 + 0.242194 * (y - 1980)) - k), d(10, nthMon(10, 2)), d(11, 3), d(11, 23)].forEach(x => h.add(x));
  const base = [...h].sort();
  base.forEach(x => { if (new Date(x + 'T12:00:00').getDay() === 0) { let n = addDays(x, 1); while (h.has(n)) n = addDays(n, 1); h.add(n); } });
  base.forEach(x => { const n2 = addDays(x, 2); if (h.has(n2) && !h.has(addDays(x, 1)) && new Date(addDays(x, 1) + 'T12:00:00').getDay() !== 0) h.add(addDays(x, 1)); });
  [d(1, 2), d(1, 3), d(12, 31)].forEach(x => h.add(x));
  return (_hol[y] = h);
}
const isOffDay = ymd => { const w = new Date(ymd + 'T12:00:00').getDay(); return w === 0 || w === 6 || jpHolidays(Number(ymd.slice(0, 4))).has(ymd); };
const monthShift = () => S.prefs.monthShift !== false;
/** 區間的起始日：遇週末／假日提前到前一個平日 */
function cycleStart(ym) {
  const sd = monthStartDay();
  const startYm = sd > 15 ? addMonths(ym, -1) : ym;
  let d = startYm + '-' + pad(sd);
  if (monthShift()) for (let i = 0; i < 10 && isOffDay(d); i++) d = addDays(d, -1);
  return d;
}
function cycleRange(ym) {
  const sd = monthStartDay();
  if (sd === 1) return { from: ym + '-01', to: monthEnd(ym) };
  return { from: cycleStart(ym), to: addDays(cycleStart(addMonths(ym, 1)), -1) };
}
function cycleKey(date) {
  const sd = monthStartDay();
  if (sd === 1) return date.slice(0, 7);
  const startYm = Number(date.slice(8, 10)) >= sd ? date.slice(0, 7) : addMonths(date.slice(0, 7), -1);
  let k = sd > 15 ? addMonths(startYm, 1) : startYm;
  if (date >= cycleStart(addMonths(k, 1))) k = addMonths(k, 1);
  else if (date < cycleStart(k)) k = addMonths(k, -1);
  return k;
}
const fmtMD = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
function cycleLabelHtml(ym) {
  if (monthStartDay() === 1) return monthLabel(ym);
  const r = cycleRange(ym);
  return `${monthLabel(ym)}<small class="rng">${fmtMD(r.from)} – ${fmtMD(r.to)}</small>`;
}
const inCycle = (t, ym) => { const r = cycleRange(ym); return t.date >= r.from && t.date <= r.to; };
const newId = () => 'T' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function money(n, cur) {
  n = Number(n) || 0;
  if (cur === 'TWD') return (n < 0 ? '-' : '') + 'NT$' + Math.abs(n).toLocaleString('zh-TW', { maximumFractionDigits: 2 });
  if (cur === 'USD') return (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
  return (n < 0 ? '-' : '') + '¥' + Math.abs(Math.round(n)).toLocaleString('ja-JP');
}
const yen = n => money(n, 'JPY');
const compact = v => Math.abs(v) >= 10000 ? (Math.round(v / 1000) / 10) + '萬' : Math.round(v).toLocaleString();
function parseAmt(s) {
  s = String(s || '').replace(/[,，\s¥$円元NT]/g, '').replace(/[×xX]/g, '*').replace(/÷/g, '/');
  if (!s) return 0;
  if (!/^[\d+\-*/.()]+$/.test(s)) return NaN;
  try { const v = Function('"use strict";return (' + s + ')')(); return Math.round(v * 100) / 100; } catch (e) { return NaN; }
}
function hashTint(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return `var(--t${h % 8 + 1})`; }
function pctChip(a, b) {
  if (!b) return '';
  const p = Math.round((a - b) / b * 100);
  return `${p > 0 ? '▲' : p < 0 ? '▼' : '±'}${Math.abs(p)}%`;
}

let toastT;
function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.classList.remove('act'); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms || 2400); }
/** 有動作按鈕的提示（例如「已刪除・復原」） */
/** 背景 AI 工作的小提示條（可同時好幾件） */
let aiJobs = 0;
function aiPill(label) {
  const el = $('#aiPill'), t0 = Date.now(); aiJobs++;
  $('#aiPillT').textContent = aiJobs > 1 ? `AI 辨識中（${aiJobs} 件）` : label;
  el.classList.add('on');
  const tick = setInterval(() => { const sec = Math.round((Date.now() - t0) / 1000); $('#aiPillS').textContent = sec + ' 秒' + (sec > 30 ? '・較慢，請稍候' : ''); }, 1000);
  $('#aiPillS').textContent = '可以繼續操作';
  return { set(t) { if (aiJobs === 1) $('#aiPillT').textContent = t; }, done() { clearInterval(tick); aiJobs = Math.max(0, aiJobs - 1); if (!aiJobs) el.classList.remove('on'); else $('#aiPillT').textContent = `AI 辨識中（${aiJobs} 件）`; } };
}
function toastAct(msg, label, fn, ms) {
  const t = $('#toast'); t.textContent = msg;
  const b = document.createElement('button'); b.textContent = label; t.appendChild(b);
  b.onclick = () => { t.classList.remove('on', 'act'); clearTimeout(toastT); fn(); };
  t.classList.add('on', 'act'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on', 'act'), ms || 5000);
}
/** App 內的確認／輸入對話框，取代瀏覽器的 confirm()、prompt() */
function dlgOpen(msg, opt) {
  opt = Object.assign({}, opt);
  if (opt.danger == null && !opt.input) opt.danger = /^(刪除|會刪除|清除)/.test(msg);
  if (opt.danger && !opt.ok) opt.ok = /^清除/.test(msg) ? '清除' : '刪除';
  return new Promise(res => {
    const d = $('#dlg'), inp = $('#dlg-in');
    $('#dlg-msg').textContent = msg;
    d.classList.toggle('danger', !!opt.danger);
    $('#dlg-ok').textContent = opt.ok || (opt.input ? '確定' : opt.danger ? '刪除' : '確定');
    $('#dlg-no').textContent = opt.cancel || '取消';
    $('#dlg-no').classList.toggle('hidden', !!opt.alert);
    inp.classList.toggle('hidden', !opt.input);
    if (opt.input) { inp.type = opt.type || 'text'; inp.inputMode = opt.inputmode || ''; inp.value = opt.value == null ? '' : opt.value; inp.placeholder = opt.placeholder || ''; }
    const done = v => { d.classList.remove('on'); document.removeEventListener('keydown', key); res(v); };
    const key = e => { if (e.key === 'Escape') done(opt.input ? null : false); if (e.key === 'Enter' && (opt.input || document.activeElement === $('#dlg-ok'))) { e.preventDefault(); $('#dlg-ok').click(); } };
    $('#dlg-ok').onclick = () => done(opt.input ? inp.value : true);
    $('#dlg-no').onclick = () => done(opt.input ? null : false);
    d.onclick = e => { if (e.target === d) done(opt.input ? null : false); };
    document.addEventListener('keydown', key);
    d.classList.add('on');
    setTimeout(() => (opt.input ? inp : $('#dlg-ok')).focus(), 60);
  });
}
const askConfirm = (msg, opt) => dlgOpen(msg, opt);
const askText = (msg, value, opt) => dlgOpen(msg, Object.assign({ input: true, value }, opt));
function busy(on, text, sub, scan) {
  $('#busy').classList.toggle('on', !!on);
  if (!on) return;
  $('#busyText').textContent = text || '處理中…'; $('#busySub').textContent = sub || '';
  $('#busyIcon').innerHTML = scan ? '<div class="scan"></div>' : '<div class="spinner"></div>';
}

// ---------- 裝置判斷（iPhone / iPad / Mac）----------
const isTouch = () => navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
// ---------- iPhone／iPad 原生 App 橋接（網頁版時為 null）----------
const NATIVE = window.KAKEIBO_NATIVE || null;
const hasNFC = () => !!(NATIVE && NATIVE.nfc);
const nativeCbs = {};
window.__nativeReply = m => { const cb = nativeCbs[m.id]; if (!cb) return; delete nativeCbs[m.id]; m.ok ? cb.res(m.data) : cb.rej(new Error((m.data && m.data.error) || '失敗')); };
function nativeCall(action, args) {
  return new Promise((res, rej) => {
    if (!NATIVE || !window.webkit || !window.webkit.messageHandlers.native) return rej(new Error('只有 App 版才能使用'));
    const id = 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2);
    nativeCbs[id] = { res, rej };
    window.webkit.messageHandlers.native.postMessage(Object.assign({ id, action }, args || {}));
  });
}
const isWide = () => matchMedia('(min-width: 1000px)').matches;
const isMac = /Mac/.test(navigator.platform || navigator.userAgent) && !isTouch();

// ---------- IndexedDB ----------
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('kakeibo', 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        db.createObjectStore('kv');
        db.createObjectStore('tx', { keyPath: 'id' });
        db.createObjectStore('ops', { keyPath: 'k', autoIncrement: true });
        db.createObjectStore('drafts', { keyPath: 'id' });
        db.createObjectStore('photos', { keyPath: 'id' });
      };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  run(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(store, mode); const r = fn(t.objectStore(store));
      t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error);
    });
  },
  get(s, k) { return this.run(s, 'readonly', st => st.get(k)); },
  put(s, v, k) { return this.run(s, 'readwrite', st => k === undefined ? st.put(v) : st.put(v, k)); },
  del(s, k) { return this.run(s, 'readwrite', st => st.delete(k)); },
  all(s) { return this.run(s, 'readonly', st => st.getAll()); },
  // 在同一個交易內讀取佇列並更新帳目，避免同步與本機寫入交錯。
  editLedger(edit, readRows = false) {
    return new Promise((resolve, reject) => {
      const t = this.db.transaction(['tx', 'ops'], 'readwrite');
      const tx = t.objectStore('tx'), queue = t.objectStore('ops');
      const rows = readRows && tx.getAll();
      const pending = queue.getAll();
      let result, failure;
      pending.onsuccess = () => {
        try { result = edit(tx, queue, pending.result, rows && rows.result); }
        catch (e) { failure = e; t.abort(); }
      };
      t.oncomplete = () => resolve(result);
      t.onabort = () => reject(failure || t.error || new Error('帳目寫入失敗'));
    });
  },
};

// ---------- 狀態 ----------
const S = {
  conn: { url: '', token: '' }, prefs: { queuePhotos: false, near: true, lastAcc: {} },
  meta: { accounts: DEFAULT_ACCOUNTS, categories: DEFAULT_CATS, stores: [], trips: [], settings: null, sheetUrl: '' },
  anaMode: 'daily',
  rates: {}, txs: [], ops: [], inflight: new Set(), drafts: [], photos: 0, reports: [], lastSync: 0,
  syncing: false, page: 'home', listMonth: today().slice(0, 7), listFilter: '全部', listAcc: '', accTab: '全部',
  anaMonth: today().slice(0, 7), rType: 'week', rRef: today(),
  inv: { lots: [], prices: {}, fx: {}, history: [], updated: '', fetched: 0 },
};
async function persist(key) { await DB.put('kv', S[key], key); }
// 外部寫入的文字日期可能使用斜線或省略前導零。以當地日曆日期比較，避免時區偏移。
function ledgerDate(value) {
  const raw = String(value ?? '').trim();
  const m = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (!m) return raw;
  return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
}
async function reload() {
  const all = await DB.all('tx');
  for (const t of all) t.date = ledgerDate(t.date);
  all.sort((a, b) => b.date.localeCompare(a.date) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  // 別的工具直接寫進試算表、還沒在 App 裡確認的紀錄：先放待確認，不算進餘額與統計
  S.ext = all.filter(t => t.ext);
  S.txs = all.filter(t => !t.ext);
  S.ops = await DB.all('ops');
  S.drafts = await DB.all('drafts');
  S.photos = (await DB.all('photos')).length;
}
const pendingCount = () => S.ops.length;
/** 類型顯示名稱（資料仍存「振替」）*/
const TL = k => k === '振替' ? '轉帳' : k;
const BASE_TYPES = ['銀行', '信用卡', '現金', '電子錢包', 'Point卡', '貸款'];
const TYPE_ICON_N = { '銀行': 'bank', '信用卡': 'card', '現金': 'cash', '電子錢包': 'wallet', 'Point卡': 'ticket', '貸款': 'home' };
const typeIcon = (t, cls) => icon(TYPE_ICON_N[t] || 'tag', cls);
function accountTypes() {
  const out = BASE_TYPES.slice();
  (S.meta.accountTypes || []).concat(S.meta.accounts.map(a => a.type)).forEach(t => { if (t && !out.includes(t)) out.push(t); });
  return out;
}
const DEFAULT_ACC_NAMES = new Set(DEFAULT_ACCOUNTS.map(a => a.name));
/** 匯入後，沒用過的預設帳戶（現金、銀行帳戶…）自動隱藏，避免和自己的帳戶混在一起 */
function visibleAccounts() {
  const used = new Set();
  S.txs.forEach(t => { used.add(t.account); if (t.toAccount) used.add(t.toAccount); });
  const custom = S.meta.accounts.filter(a => !DEFAULT_ACC_NAMES.has(a.name));
  if (custom.length < 2) return S.meta.accounts;
  return S.meta.accounts.filter(a => !DEFAULT_ACC_NAMES.has(a.name) || used.has(a.name) || Number(a.initial));
}
const accMap = () => Object.fromEntries(S.meta.accounts.map(a => [a.name, a]));
const cats = type => (S.meta.categories && S.meta.categories[type] && S.meta.categories[type].length) ? S.meta.categories[type] : DEFAULT_CATS[type];
function catInfo(type, name) {
  const c = cats(type).find(x => x.name === name);
  // 預設分類一律用對應的線條圖示；自訂分類用自己選的（舊的 emoji 會轉成線條）
  const def = (DEFAULT_CATS[type] || []).find(x => x.name === name);
  const raw = c ? c.icon : '';
  const nm = ICONS[raw] ? raw : def ? def.icon : glyphName(raw, type === '振替' ? 'transfer' : type === '收入' ? 'wallet' : 'box');
  return { name, raw: nm, icon: icon(nm) };
}

// ---------- API ----------
async function api(action, payload, timeout, conn = S.conn) {
  if (!conn.url || !conn.token) throw new Error('尚未連線 Google 試算表');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout || 90000);
  try {
    const res = await fetch(conn.url, {
      method: 'POST', redirect: 'follow', signal: ctl.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ token: conn.token, action }, payload || {})),
    });
    let j;
    try { j = await res.json(); } catch (e) { throw new Error('伺服器回應格式錯誤（請確認部署權限為「所有人」）'); }
    if (!j.ok) throw new Error(j.error || '伺服器錯誤');
    return j.data;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('連線逾時');
    if (e instanceof TypeError) throw new Error('無法連線');
    throw e;
  } finally { clearTimeout(timer); }
}
const canOnline = () => navigator.onLine && !!S.conn.url && !!S.conn.token;

// ---------- 本機寫入 + 同步佇列 ----------
const stripTx = t => { const o = Object.assign({}, t); delete o._pending; delete o.ext; delete o.unconfirmed; return o; };
async function localSaveTx(tx, isEdit) {
  const existed = S.txs.some(x => x.id === tx.id) || (S.ext || []).some(x => x.id === tx.id);
  delete tx.ext; delete tx.unconfirmed;
  tx._pending = true;
  await DB.editLedger((rows, queue, ops) => {
    rows.put(tx);
    const ex = ops.find(o => o.op === 'add' && o.tx.id === tx.id && !S.inflight.has(o.k));
    queue.put(ex ? { ...ex, tx: stripTx(tx) } : { op: 'add', tx: stripTx(tx), replace: !!isEdit || existed });
  });
  learnStore(tx);
  await reload();
}
/** 待確認（外部寫入）的紀錄直接確認 */
async function confirmExt(ids) {
  await DB.editLedger((tx, queue, ops, rows) => {
    const selected = new Set(ids);
    for (const row of rows) if (selected.has(row.id)) { delete row.ext; tx.put(row); }
    queue.put({ op: 'confirm', ids });
  }, true);
  await reload();
}
async function localDeleteTx(id) {
  await DB.editLedger((tx, queue, ops) => {
    tx.delete(id);
    const add = ops.find(o => o.op === 'add' && o.tx.id === id && !S.inflight.has(o.k));
    if (add) queue.delete(add.k);
    if (!add || add.replace) queue.put({ op: 'del', id });
  });
  await reload();
}
function learnStore(tx) {
  if (!tx.store || tx.type === '振替') return;
  const list = S.meta.stores || (S.meta.stores = []);
  let s = list.find(x => x.name === tx.store);
  if (!s) { s = { name: tx.store, address: '', phone: '', category: '', count: 0 }; list.push(s); }
  s.address = tx.storeAddress || s.address; s.phone = tx.storePhone || s.phone; s.category = tx.category || s.category;
  s.count = (s.count || 0) + 1; s.last = tx.date;
  persist('meta');
}

let syncAgain = false;
async function sync(manual) {
  if (S.syncing) { syncAgain = true; return; }
  if (!canOnline()) { renderSync(); if (manual) toast(navigator.onLine ? '請先到設定連線 Google 試算表' : '目前離線，資料已存在手機，連線後自動同步'); return; }
  S.syncing = true; renderSync();
  try {
    const ops = await DB.all('ops');
    S.inflight = new Set(ops.map(o => o.k));
    if (ops.length) {
      const r = await api('push', { ops: ops.map(o => { const c = Object.assign({}, o); delete c.k; return c; }) });
      if (!Array.isArray(r?.results) || r.results.length !== ops.length) {
        throw new Error('同步回覆不完整，已保留待同步操作');
      }
      const accepted = ops.filter((o, i) => r.results[i]?.ok === true);
      await DB.editLedger((tx, queue) => {
        for (const op of accepted) queue.delete(op.k);
      });
      S.ops = await DB.all('ops');
      if (accepted.length !== ops.length) {
        const failed = r.results.find(x => x?.ok !== true);
        throw new Error((ops.length - accepted.length) + ' 筆操作待重試：' + (failed?.error || '未確認成功'));
      }
    }
    const d = await api('pull');
    if (!Array.isArray(d?.transactions) || !Array.isArray(d.accounts)) throw new Error('帳本資料不完整');
    const rest = await DB.editLedger((tx, queue, rest, rows) => {
      const pendIds = new Set(rest.filter(o => o.op === 'add').map(o => o.tx.id));
      const delIds = new Set(rest.filter(o => o.op === 'del').map(o => o.id));
      const localPend = rows.filter(t => pendIds.has(t.id));
      const twdPend = {}; rest.filter(o => o.op === 'twdFill').forEach(o => o.items.forEach(x => twdPend[x.id] = x.twd));
      const confIds = new Set(rest.filter(o => o.op === 'confirm').flatMap(o => o.ids || [o.id]));
      d.transactions.forEach(t => { if (t.id in twdPend) t.twd = twdPend[t.id]; if (t.unconfirmed && !confIds.has(t.id)) t.ext = true; delete t.unconfirmed; });
      tx.clear();
      for (const t of d.transactions) if (!pendIds.has(t.id) && !delIds.has(t.id)) tx.put(t);
      for (const t of localPend) tx.put(t);
      return rest;
    }, true);
    const accounts = d.accounts.slice();
    rest.filter(o => o.op === 'account').forEach(o => { if (!accounts.some(a => a.name === o.account.name)) accounts.push(o.account); });
    const trips = (d.trips || []).slice();
    rest.filter(o => o.op === 'trip').forEach(o => { const i = trips.findIndex(t => t.id === o.trip.id); if (i >= 0) trips[i] = o.trip; else trips.push(o.trip); });
    const delTrips = new Set(rest.filter(o => o.op === 'tripDel').map(o => o.id));
    if (!rest.some(o => o.op === 'settings' && o.settings && 'monthShift' in o.settings) && d.settings && typeof d.settings.monthShift === 'boolean' && d.settings.monthShift !== monthShift()) { S.prefs.monthShift = d.settings.monthShift; await persist('prefs'); S.listMonth = S.anaMonth = cycleKey(today()); }
    if (!rest.some(o => o.op === 'settings') && d.settings && d.settings.monthStart && d.settings.monthStart !== S.prefs.monthStart) { S.prefs.monthStart = d.settings.monthStart; await persist('prefs'); S.listMonth = S.anaMonth = cycleKey(today()); }
    if (!rest.some(o => o.op === 'settings' && o.settings && o.settings.accOrder) && d.settings && Array.isArray(d.settings.accOrder) && d.settings.accOrder.length) { S.prefs.accOrder = d.settings.accOrder; await persist('prefs'); }
    if (!rest.some(o => o.op === 'settings' && o.settings && 'defaultPay' in o.settings) && d.settings && d.settings.defaultPay) { S.prefs.defaultPay = d.settings.defaultPay; await persist('prefs'); }
    for (const k of ['brokers', 'accRegion', 'loans', 'furusato', 'budgets']) {
      if (!rest.some(o => o.op === 'settings' && o.settings && o.settings[k]) && d.settings && d.settings[k] && typeof d.settings[k] === 'object') { S.prefs[k] = d.settings[k]; await persist('prefs'); }
    }
    if (!rest.some(o => o.op === 'settings' && o.settings && o.settings.cardBills) && d.settings && d.settings.cardBills && typeof d.settings.cardBills === 'object') { S.prefs.cardBills = d.settings.cardBills; await persist('prefs'); }
    const acTypes = (d.accountTypes || []).concat(rest.filter(o => o.op === 'accountType').map(o => o.name));
    S.meta = { storeRules: d.storeRules || [], accountTypes: acTypes, accounts, categories: d.categories, stores: d.stores, trips: trips.filter(t => !delTrips.has(t.id)), settings: d.settings, sheetUrl: d.sheetUrl };
    await persist('meta');
    S.lastSync = Date.now(); await persist('lastSync');
    await reload();
    S.syncErr = '';
    if (manual) toast('✓ 已同步');
    processPhotoQueue();
    setTimeout(fillTwdAll, 300);
  } catch (e) {
    S.syncErr = e.message;
    if (manual) toast('同步失敗：' + e.message, 4500);
  }
  S.syncing = false; S.inflight = new Set();
  renderSync(); renderPage();
  if (syncAgain) { syncAgain = false; sync(); }
}

// ---------- 匯率（1 台幣 = ? 日圓）----------
async function fetchT(url, ms) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms || 6000);
  try { return await fetch(url, { signal: c.signal }); } finally { clearTimeout(t); }
}
async function getRate(date) {
  const hit = S.rates[date];
  if (hit && !(date >= today() && Date.now() - (hit.at || 0) > 3600e3)) return hit;
  if (navigator.onLine) {
    const urls = [];
    if (date >= today()) urls.push('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/twd.json');
    for (let b = 0; b < 3; b++) {
      const d = addDays(date, -b);
      urls.push(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${d}/v1/currencies/twd.json`, `https://${d}.currency-api.pages.dev/v1/currencies/twd.json`);
    }
    try {
      const v = await Promise.any(urls.map(async u => {
        const r = await fetchT(u, 5000);
        if (!r.ok) throw new Error('http');
        const j = await r.json();
        if (!(j.twd && j.twd.jpy > 0)) throw new Error('bad');
        return { rate: Math.round(j.twd.jpy * 10000) / 10000, date: j.date, at: Date.now(), _u: urls.indexOf(u) };
      }));
      delete v._u; S.rates[date] = v; persist('rates'); return v;
    } catch (e) {}
    if (canOnline()) {
      try { const v = await api('rate', { date }, 20000); v.at = Date.now(); S.rates[date] = v; persist('rates'); return v; } catch (e) {}
    }
  }
  const keys = Object.keys(S.rates).sort();
  if (keys.length) { const k = keys.filter(x => x <= date).pop() || keys[keys.length - 1]; return Object.assign({}, S.rates[k], { est: true }); }
  return { rate: 4.8, date: null, est: true };
}
function latestRate() {
  const keys = Object.keys(S.rates).sort();
  if (keys.length) return S.rates[keys[keys.length - 1]].rate;
  const t = S.txs.find(x => x.currency === 'TWD' && x.rate > 0);
  return t ? t.rate : 4.8;
}

// ---------- 地區：日本／台灣（頂部切換，兩邊的頁面完全分開）----------
const REG = () => S.prefs.region === 'tw' ? 'tw' : 'jp';
const RC = () => REG() === 'tw' ? 'TWD' : 'JPY';
const rm = v => money(v, RC());
/** 帳戶屬於哪一區：設定裡指定的 → 台幣帳戶、貸款、台灣發行的卡（Richart 等）＝台灣 → 其他＝日本 */
const accRegion = a => !a ? 'jp' : ((S.prefs.accRegion || {})[a.name] || (a.currency === 'TWD' || a.type === '貸款' || wantsTwd(a) ? 'tw' : 'jp'));
/** 這區要算的紀錄：日幣的算日本（包含 Richart 在日本刷的），台幣的算台灣。
 *  台灣區把金額欄換成台幣（_jpy 保留原本的日圓），所以首頁、明細、分析都直接用同一套計算 */
let _rt = null;
function RT() {
  if (_rt && _rt.reg === REG() && _rt.src === S.txs) return _rt.out;
  const tw = REG() === 'tw';
  const out = tw ? S.txs.filter(t => t.currency === 'TWD').map(t => Object.assign({}, t, { jpy: t.original, _jpy: t.jpy })) : S.txs.filter(t => t.currency !== 'TWD');
  _rt = { reg: REG(), src: S.txs, out };
  Promise.resolve().then(() => { _rt = null; });
  return out;
}
/** 帳戶餘額換成這區的幣別 */
function accRegAmt(a) {
  if (REG() !== 'tw') return a.jpy;
  if (a.currency === 'TWD') return a.balance;
  const d = showsTwd(a) ? dispBalance(a) : null;
  return d != null ? d : a.balance / latestRate();
}
async function setRegion(r) {
  if (REG() === r) return;
  S.prefs.region = r; await persist('prefs');
  _rt = null; S.accTab = '全部'; S.listAcc = ''; S.prefs.anaCats = [];
  renderRegion(); renderPage();
  toast(r === 'tw' ? '台灣帳務' : '日本帳務', 1200);
}
function renderRegion() {
  const tw = REG() === 'tw';
  document.documentElement.classList.toggle('reg-tw', tw);
  $$('#regSeg button').forEach(b => b.classList.toggle('on', b.dataset.reg === REG()));
  if (window.jaApply) jaApply();
}

// ---------- 計算 ----------
function amtIn(t, accName, side) {
  const a = accMap()[accName];
  if (!a) return 0;
  if (side === 'to' && Number(t.toAmount) > 0) return Number(t.toAmount);
  if (t.currency === a.currency) return t.original;
  if (a.currency === 'JPY') return t.jpy;
  // 台幣的卡在日本刷（日幣紀錄）：有帳單上實際扣的台幣就用它，否則用消費日的匯率換算
  if (a.currency === 'TWD' && t.currency === 'JPY') return Number(t.twd) > 0 ? Number(t.twd) : Math.round(t.jpy / txRate(t));
  return t.rate > 0 ? t.jpy / t.rate : 0;
}
function balances() {
  const bal = {};
  S.meta.accounts.forEach(a => bal[a.name] = Number(a.initial) || 0);
  S.txs.forEach(t => {
    if (t.type === '支出' && t.account in bal) bal[t.account] -= amtIn(t, t.account);
    if (t.type === '收入' && t.account in bal) bal[t.account] += amtIn(t, t.account);
    if (t.type === '振替') {
      if (t.account in bal) bal[t.account] -= amtIn(t, t.account);
      if (t.toAccount in bal) bal[t.toAccount] += amtIn(t, t.toAccount, 'to');
    }
  });
  const r = latestRate();
  const list = S.meta.accounts.map(a => {
    const b = Math.round(bal[a.name] * 100) / 100;
    return Object.assign({}, a, { balance: b, jpy: a.currency === 'TWD' ? b * r : b });
  });
  const assets = list.filter(a => a.type !== '信用卡' && a.type !== '貸款').reduce((s, a) => s + a.jpy, 0);
  const debt = list.filter(a => a.type === '信用卡' || a.type === '貸款').reduce((s, a) => s + Math.min(0, a.jpy), 0);
  return { list, assets, debt, net: assets + debt };
}
function stats(from, to) {
  const am = accMap();
  const s = { income: 0, expense: 0, byCat: {}, byPay: {}, byStore: {}, transfers: [], count: 0, twd: 0, twdJpy: 0, daily: {}, tripExp: 0, tripInc: 0, exclExp: 0, exclInc: 0 };
  RT().forEach(t => {
    if (t.date < from || t.date > to) return;
    // 出差：另計，不併入日常收支
    if (t.trip && t.type !== '振替') { if (t.type === '支出') s.tripExp += t.jpy; else s.tripInc += t.jpy; return; }
    if (isExcluded(t)) { if (t.type === '支出') s.exclExp += t.jpy; else s.exclInc += t.jpy; return; }
    if (t.type === '支出') {
      s.expense += t.jpy; s.count++;
      const c = t.category || '其他'; s.byCat[c] = (s.byCat[c] || 0) + t.jpy;
      const p = am[t.account] ? am[t.account].type : '其他'; s.byPay[p] = (s.byPay[p] || 0) + t.jpy;
      if (t.store) { const st = s.byStore[t.store] || (s.byStore[t.store] = { total: 0, n: 0 }); st.total += t.jpy; st.n++; }
      if (t.currency === 'TWD') { s.twd += t.original; s.twdJpy += t.jpy; }
      s.daily[t.date] = (s.daily[t.date] || 0) + t.jpy;
    } else if (t.type === '收入') s.income += t.jpy;
    else if (t.type === '振替') s.transfers.push(t);
  });
  s.net = s.income - s.expense;
  return s;
}
const monthStats = ym => { const r = cycleRange(ym); return stats(r.from, r.to); };
