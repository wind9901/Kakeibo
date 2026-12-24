// IKURAですか — 記帳：記帳表單、出差、品項、收據辨識、連拍、多張收據、剪貼簿、店家查詢
// （由 app.js 拆分；檔案依 index.html 的順序載入，彼此共用全域函式）
'use strict';
// ---------- 記帳表單 ----------
const E = {};
function resetEntry() {
  Object.assign(E, { forced: false, group: '', type: '支出', currency: 'JPY', category: '', editId: null, draftId: null, source: '手動', placeId: '', createdAt: null, wasPending: false, rateInfo: null, tax: 'in', taxBase: 0, totalManual: false, silent: false });
  setTaxUI();
  setInst(0); $('#e-amount').value = ''; $('#e-toAmt').value = ''; $('#e-store').value = ''; $('#e-addr').value = ''; $('#e-phone').value = ''; $('#e-note').value = '';
  $('#e-items').innerHTML = ''; $('#e-itemSum').textContent = ''; $('#e-date').value = today(); $('#e-sub').value = ''; $('#e-unit').value = ''; $('#e-liters').value = ''; $('#e-odo').value = ''; $('#e-fuelCalc').textContent = '';
  $('#e-trip').checked = false; E.dailyTouched = false; $('#e-daily').checked = true; E.tripId = ''; E.px = false; $('#e-px').checked = false; $('#e-pxRow').classList.remove('on'); E.moreAuto = false; $('#e-more').open = false;
  $('#e-tripSel').innerHTML = ''; $('#e-tnName').value = ''; $('#e-tnFrom').value = ''; $('#e-tnTo').value = ''; onTripChange();
}
function onCatChange() {
  if ($('#e-subSel')) fillSubList();
  const car = E.type === '支出' && E.category === '汽車';
  $('#e-subChipsRow').classList.toggle('hidden', !car);
  if (car) {
    const cur = $('#e-sub').value.trim();
    $('#e-subChips').innerHTML = CAR_SUBS.map(([n, ic]) => `<button class="chip ${n === cur ? 'on' : ''}" data-sc="${n}">${ic} ${n}</button>`).join('');
    $$('#e-subChips [data-sc]').forEach(b => b.onclick = () => { $('#e-sub').value = b.dataset.sc; onCatChange(); });
  }
  const fuel = car && carGroupName($('#e-sub').value) === '加油';
  $('#e-dailyRow').classList.toggle('hidden', E.type === '振替' || $('#e-trip').checked || E.px);
  $('#e-pxRow').classList.toggle('hidden', E.type === '振替' || $('#e-trip').checked);
  autoDaily();
  $('#e-fuelGroup').classList.toggle('hidden', !fuel);
  if (fuel) fuelCalc();
}
function fuelCalc(src) {
  const unit = parseAmt($('#e-unit').value), lit = parseAmt($('#e-liters').value), amt = parseAmt($('#e-amount').value);
  if (src !== 'amount' && unit > 0 && lit > 0 && !(amt > 0)) { $('#e-amount').value = Math.round(unit * lit); updateConv(); }
  else if (unit > 0 && amt > 0 && !(lit > 0) && src !== 'liters') $('#e-liters').value = Math.round(amt / unit * 100) / 100;
  else if (lit > 0 && amt > 0 && !(unit > 0) && src !== 'unit') $('#e-unit').value = Math.round(amt / lit * 10) / 10;
  const odo = parseAmt($('#e-odo').value), l2 = parseAmt($('#e-liters').value);
  const prev = fuelLog().filter(r => r.odo > 0 && r.t.id !== E.editId && r.date <= ($('#e-date').value || today())).pop();
  $('#e-fuelCalc').textContent = odo > 0 && prev && odo > prev.odo && l2 > 0 ? `油耗 ${Math.round((odo - prev.odo) / l2 * 10) / 10} km/L（距上次 ${odo - prev.odo} km）` : prev ? `上次里程 ${prev.odo.toLocaleString()} km` : '';
}
// ---------- 出差：每一趟分開記（例：11/11–11/13 四日市）----------
const tripsAll = () => (S.meta.trips || []).slice().sort((a, b) => String(b.start).localeCompare(String(a.start)));
const tripRange = t => t.start ? `${fmtMD(t.start)}${t.end && t.end !== t.start ? '–' + fmtMD(t.end) : ''}` : '';
const tripDays = t => t.start && t.end ? Math.round((new Date(t.end + 'T12:00:00') - new Date(t.start + 'T12:00:00')) / 864e5) + 1 : 1;
/** 涵蓋這一天的出差（多個重疊時取最近開始的） */
const tripCover = d => tripsAll().find(t => t.start && t.start <= d && (t.end || t.start) >= d) || null;
/** 這筆紀錄屬於哪一趟：有指定就用指定的，否則依日期自動對應 */
function tripOf(t) {
  if (!t.trip) return null;
  if (t.trip !== '1') { const x = (S.meta.trips || []).find(r => r.id === t.trip); if (x) return x; }
  return tripCover(t.date);
}
async function saveTrip(t) {
  const list = S.meta.trips = S.meta.trips || [];
  const i = list.findIndex(x => x.id === t.id); if (i >= 0) list[i] = t; else list.push(t);
  await persist('meta'); await DB.put('ops', { op: 'trip', trip: t });
}
async function deleteTripLocal(id) {
  S.meta.trips = (S.meta.trips || []).filter(x => x.id !== id);
  await persist('meta'); await DB.put('ops', { op: 'tripDel', id });
  // 指定到這一趟的紀錄改回「依日期自動對應」
  for (const t of S.txs.filter(x => x.trip === id)) await localSaveTx(Object.assign({}, t, { trip: '1' }), !t._pending);
}
function fillTripSel(cur) {
  const d = $('#e-date').value || today();
  const auto = tripCover(d);
  $('#e-tripSel').innerHTML = `<option value="">依日期自動${auto ? `（${esc(auto.name)}）` : '（還沒建立這幾天的出差）'}</option>`
    + tripsAll().filter(t => !t.closed || t.id === cur).map(t => `<option value="${esc(t.id)}" ${t.id === cur ? 'selected' : ''}>${esc(t.name)}　${tripRange(t)}</option>`).join('')
    + `<option value="__new">＋ 新增一趟出差…</option>`;
  if (cur && !tripsAll().some(t => t.id === cur)) $('#e-tripSel').value = '';
}
function onTripSel() {
  const nw = $('#e-tripSel').value === '__new';
  $('#e-tripNew').classList.toggle('hidden', !nw);
  if (nw) { const d = $('#e-date').value || today(); if (!$('#e-tnFrom').value) $('#e-tnFrom').value = d; if (!$('#e-tnTo').value) $('#e-tnTo').value = d; setTimeout(() => $('#e-tnName').focus(), 50); }
}
function onTripChange() {
  const on = $('#e-trip').checked;
  $('#e-tripPick').classList.toggle('hidden', !on);
  if (on) { if (!$('#e-tripSel').options.length) fillTripSel(E.tripId || ''); } else $('#e-tripNew').classList.add('hidden');
  $('#e-tripRow').classList.toggle('on', on);
  $('#e-tripHint').classList.toggle('hidden', !on);
  $('#e-dailyRow').classList.toggle('hidden', on || E.type === '振替' || E.px);
  $('#e-pxRow').classList.toggle('hidden', on || E.type === '振替');
  onDailyChange();
}
/** 計入日常開銷：沒手動切換過時，依規則自動決定（車貸、購車預設不計入） */
function autoDaily() {
  if (E.dailyTouched) return;
  $('#e-daily').checked = !defaultExcluded({ category: E.category, sub: $('#e-sub').value, note: $('#e-note').value, store: $('#e-store').value });
  onDailyChange();
}
function onDailyChange() {
  const off = !$('#e-daily').checked && !$('#e-trip').checked && E.type !== '振替';
  $('#e-dailyRow').classList.toggle('off', off);
  $('#e-dailyHint').textContent = off ? '這筆不會算進本月支出、圖表與省錢建議（仍會計入帳戶餘額）' : '算進本月支出、圖表與省錢建議';
  updateMoreSum();
}
/** 「更多選項」摘要：有特別設定時顯示出來，並自動展開一次 */
function updateMoreSum() {
  const m = $('#e-more'); if (!m) return;
  m.classList.toggle('hidden', E.type === '振替');
  const on = [];
  if (E.px) on.push('代購');
  if ($('#e-trip').checked) on.push('出差');
  else if (!E.px && !$('#e-daily').checked) on.push('不算日常開銷');
  $('#e-moreSum').innerHTML = on.length ? on.map(x => `<b>${x}</b>`).join('・') : '代購・日常開銷・出差';
  if (on.length && !E.moreAuto) { m.open = true; E.moreAuto = true; }
}
/** 這個分類用過的子分類（常用的排前面） */
function usedSubs(type, category) {
  const n = {};
  S.txs.forEach(t => { if (t.type === type && t.category === category && t.sub) n[t.sub] = (n[t.sub] || 0) + 1; });
  if (category === '汽車') CAR_SUBS.forEach(([x]) => { if (!(x in n)) n[x] = 0; });
  return Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b));
}
/** 子分類下拉選單：用過的項目 ＋ 不填 ＋ 新增 */
function subOptions(type, category, cur) {
  const list = usedSubs(type, category);
  if (cur && !list.includes(cur)) list.unshift(cur);
  return `<option value="">（不填）</option>` + list.map(x => `<option value="${esc(x)}" ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('') + `<option value="__new">＋ 新增子分類…</option>`;
}
async function askNewSub(category) {
  const v = await askText(`「${category}」的新子分類名稱`);
  return v == null ? null : v.trim().slice(0, 30);
}
function fillSubList() {
  $('#e-subSel').innerHTML = subOptions(E.type, E.category, $('#e-sub').value.trim());
}
function fillAccSelects() {
  // 目前這區的帳戶排前面
  const A = visibleAccounts().slice().sort((x, y) => (accRegion(x) === REG() ? 0 : 1) - (accRegion(y) === REG() ? 0 : 1));
  const opts = A.map(a => `<option value="${esc(a.name)}">${esc(a.name)}${a.currency === 'TWD' ? '（台幣）' : ''}</option>`).join('');
  $('#e-acc').innerHTML = opts; $('#e-to').innerHTML = opts;
}
function firstAcc(type, currency) {
  const A = visibleAccounts();
  return (A.find(a => a.type === type && (!currency || a.currency === currency)) || A.find(a => a.type === type) || {}).name;
}
function setType(t, keepCat) {
  E.type = t;
  $$('#e-type button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  const list = cats(t);
  if (!keepCat || !list.some(c => c.name === E.category)) E.category = list[0].name;
  renderCats();
  const tr = t === '振替';
  $('#e-toRow').classList.toggle('hidden', !tr);
  $('#e-storeGroup').classList.toggle('hidden', tr);
  $('#e-itemsGroup').classList.toggle('hidden', t !== '支出');
  $('#e-taxRow').classList.toggle('hidden', t !== '支出');
  $('#e-tripRow').classList.toggle('hidden', tr);
  if (tr) { $('#e-trip').checked = false; onTripChange(); }
  fillSubList(); renderSplit();
  $('#e-accLbl').textContent = t === '支出' ? '付款' : t === '收入' ? '存入' : '轉出';
  if (!keepCat) {
    const last = S.prefs.lastAcc && S.prefs.lastAcc[t];
    if (t === '收入') $('#e-acc').value = last || firstAcc('銀行', 'JPY') || $('#e-acc').value;
    else if (t === '支出' && last && accMap()[last]) $('#e-acc').value = last;
    if (tr) applyPreset();
  }
  onAccChange(); onCatChange();
}
function renderCats() {
  $('#e-cats').innerHTML = cats(E.type).filter(c => c.name !== 'ふるさと納税' || REG() === 'jp' || c.name === E.category).map(c => `<button class="cat ${c.name === E.category ? 'on' : ''}" data-c="${esc(c.name)}"><div class="ico" style="background:${hashTint(c.name)}">${catInfo(E.type, c.name).icon}</div><span>${esc(c.name)}</span></button>`).join('') +
    `<button class="cat add" id="e-catAdd"><div class="ico">＋</div><span>新增</span></button>`;
  $('#e-catAdd').onclick = () => openCategoryEditor(E.type);
  $$('#e-cats .cat[data-c]').forEach(b => b.onclick = () => {
    const prev = E.category;
    if (E.type === '支出') $$('#e-items .i-c').forEach(sel => { if (sel.value === prev) sel.value = b.dataset.c; });
    E.category = b.dataset.c;
    itemSum(); fillSubList(); onCatChange();
    if (E.type === '收入' && E.category === '出差報銷') { $('#e-trip').checked = true; onTripChange(); }
    $$('#e-cats .cat[data-c]').forEach(x => x.classList.toggle('on', x === b));
    if (E.type === '振替') applyPreset();
  });
}
function applyPreset() {
  const p = TRANSFER_PRESETS[E.category];
  if (p) {
    if (p[0]) { const a = firstAcc(p[0], 'JPY'); if (a) $('#e-acc').value = a; }
    if (p[1]) { const a = firstAcc(p[1], 'JPY'); if (a) $('#e-to').value = a; }
    if (E.category === '換匯') { const a = S.meta.accounts.find(x => x.currency === 'TWD'); if (a) $('#e-to').value = a.name; }
  }
  onAccChange();
}
function onAccChange() {
  const am = accMap(); const from = am[$('#e-acc').value]; const to = am[$('#e-to').value];
  // 台幣帳戶：在台灣區預設台幣；在日本區（例如台灣的信用卡在日本刷）維持日幣，可以自己切換
  if (from && from.currency === 'TWD' && REG() === 'tw') { E.forced = true; setCurrency('TWD'); }
  else if (from && from.currency === 'TWD' && from.type !== '信用卡' && from.type !== '貸款') { E.forced = true; setCurrency('TWD'); }
  else if (E.forced) { E.forced = false; setCurrency('JPY'); }
  const cross = E.type === '振替' && from && to && from.currency !== to.currency;
  $('#e-toAmtRow').classList.toggle('hidden', !cross);
  if (cross) $('#e-toAmt').previousElementSibling.textContent = to.currency === 'TWD' ? '轉入 NT$' : '轉入 ¥';
  let h = '';
  if (E.type === '振替') {
    const p = TRANSFER_PRESETS[E.category];
    h = (p ? p[2] + '。' : '') + '轉帳只在帳戶間移動金額，不算收入或支出。';
  } else if (from && from.type === '信用卡' && E.currency === 'TWD') h = '用日本信用卡刷台幣，會以當天匯率換算成日圓記在卡上。';
  $('#e-tHint').textContent = h; $('#e-tHint').classList.toggle('hidden', !h);
  updateConv(); updInst();
}
// ---- 分期（只有信用卡支出可以設定）
const INST_OPTS = [2, 3, 5, 6, 10, 12, 15, 18, 20, 24, 30, 36];
function updInst() {
  const a = accMap()[$('#e-acc').value];
  const show = E.type === '支出' && !!a && a.type === '信用卡';
  $('#e-instGroup').classList.toggle('hidden', !show);
  const sel = $('#e-inst');
  if (sel.options.length < 2) sel.innerHTML = '<option value="0">一次付清</option>' + INST_OPTS.map(n => `<option value="${n}">分 ${n} 期</option>`).join('');
  const n = Number(sel.value) || 0, amt = entryAmount();
  $('#e-instRow').classList.toggle('on', n > 1);
  $('#e-instHint').textContent = n > 1 ? (amt > 0 ? `每期約 ${money(instAmount(amt, n, 1), E.currency)}・帳單分 ${n} 個月計入` : `帳單分 ${n} 個月計入`) : '一次付清';
}
function setInst(n) {
  n = Math.round(Number(n) || 0);
  const sel = $('#e-inst'); updInst();
  if (n > 1 && !INST_OPTS.includes(n)) sel.insertAdjacentHTML('beforeend', `<option value="${n}">分 ${n} 期</option>`);
  sel.value = n > 1 ? String(n) : '0'; updInst();
}
function setCurrency(c) {
  // 台幣的卡也可以記日幣（在日本刷）；台幣銀行帳戶、現金維持台幣
  const am = accMap(); const from = am[$('#e-acc').value];
  if (from && from.currency === 'TWD' && from.type !== '信用卡' && c !== 'TWD' && !E.allowJpy) c = 'TWD';
  E.currency = c;
  const b = $('#e-cur');
  b.textContent = c === 'TWD' ? 'NT$ 台幣' : '¥ 日圓';
  b.classList.toggle('twd', c === 'TWD');
  updateConv();
}
let convSeq = 0;
async function updateConv() {
  const amt = entryAmount();
  const am = accMap(); const from = am[$('#e-acc').value]; const to = am[$('#e-to').value];
  const needRate = E.currency === 'TWD' || (from && from.currency === 'TWD') || (E.type === '振替' && to && to.currency === 'TWD');
  const conv = $('#e-conv');
  if (isNaN(amt)) { conv.innerHTML = '<span class="exp">金額格式錯誤</span>'; return; }
  if (!needRate) { conv.innerHTML = /[+\-*/]/.test($('#e-amount').value) && amt ? `= <b>${yen(amt)}</b>` : ''; E.rateInfo = null; return; }
  const seq = ++convSeq;
  conv.textContent = '取得匯率中…';
  const r = await getRate($('#e-date').value || today());
  if (seq !== convSeq) return;
  E.rateInfo = r;
  const rateTxt = `1 NT$ = ${r.rate} 円${r.date ? `（${r.date.slice(5).replace('-', '/')}）` : ''}${r.est ? '・離線估算，同步時以當天匯率更新' : ''}`;
  if (E.currency === 'TWD') conv.innerHTML = amt ? `≈ <b>${yen(amt * r.rate)}</b>・${rateTxt}` : rateTxt;
  else conv.innerHTML = amt ? `≈ <b>${money(amt / r.rate, 'TWD')}</b>・${rateTxt}` : rateTxt;
  if (E.type === '振替' && from && to && from.currency !== to.currency && amt) {
    $('#e-toAmt').placeholder = '約 ' + (to.currency === 'TWD' ? money(amt / r.rate, 'TWD') : yen(amt * r.rate));
  }
}

function addItemRow(it) {
  it = it || { name: '', name_zh: '', qty: 1, subtotal: '' };
  const d = document.createElement('div');
  d.className = 'item';
  const cat = it.category && cats('支出').some(c => c.name === it.category) ? it.category : E.category;
  const tx = it.tax === '10' || it.tax === '8' ? it.tax : (it.subtotal === '' && E.tax !== 'in' ? E.tax : '');
  d.innerHTML = `<label class="i-cw" title="分類">${catInfo('支出', cat).icon}<select class="i-c">${cats('支出').map(c => `<option value="${esc(c.name)}" ${c.name === cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <input class="i-n" placeholder="品名" value="${esc(it.name_zh || it.name)}" data-orig="${esc(it.name)}">
    <input class="i-q r num" inputmode="decimal" value="${esc(it.qty)}" placeholder="數">
    <input class="i-s r num" inputmode="decimal" value="${esc(it.subtotal)}" placeholder="小計">
    <button type="button" class="i-t ${tx ? 'on' : ''}" data-v="${tx}" title="這個品項的金額：税込／未稅 10%／未稅 8%">${tx ? tx + '%' : '込'}</button>
    <button type="button" class="i-p ${it.proxy ? 'on' : ''} ${E.px ? 'dim' : ''}" data-v="${it.proxy ? '1' : ''}" title="代購：幫別人買的，不算日常開銷">代</button>
    <button class="del">${icon('x')}</button>`;
  d.querySelector('.del').onclick = () => { d.remove(); itemSum(); };
  d.querySelector('.i-s').oninput = itemSum;
  d.querySelector('.i-c').onchange = e => { e.target.parentElement.querySelector('svg').outerHTML = catInfo('支出', e.target.value).icon; itemSum(); };
  d.querySelector('.i-p').onclick = e => { const b = e.currentTarget; const on = b.dataset.v !== '1'; b.dataset.v = on ? '1' : ''; b.classList.toggle('on', on); itemSum(); };
  d.querySelector('.i-t').onclick = e => { const b = e.currentTarget; const nx = { '': '10', '10': '8', '8': '' }[b.dataset.v || '']; setItemTax(b, nx); E.totalManual = false; itemSum(); };
  $('#e-items').appendChild(d);
  itemSum();
}
function readItems() {
  return $$('#e-items .item').map(r => {
    const n = $('.i-n', r), q = parseAmt($('.i-q', r).value) || 1, s = parseAmt($('.i-s', r).value) || 0;
    const tx = $('.i-t', r).dataset.v || '';
    return { name: n.dataset.orig || n.value, name_zh: n.value, qty: q, price: Math.round(s / q * 100) / 100, subtotal: s, category: $('.i-c', r).value || E.category, ...(tx ? { tax: tx } : {}), ...($('.i-p', r).dataset.v === '1' ? { proxy: 1 } : {}) };
  }).filter(x => x.name_zh || x.name || x.subtotal > 0); // 沒填品名、只填小計也算
}
function itemSum() {
  const s = readItems().reduce((a, b) => a + b.subtotal, 0);
  $('#e-itemSum').textContent = s ? '小計合計 ' + money(s, E.currency) : '';
  applyTotals();
  renderSplit();
}
function setItemTax(b, v) { b.dataset.v = v; b.textContent = v ? v + '%' : '込'; b.classList.toggle('on', !!v); }

// ---------- 小計自動加總・稅額 ----------
const TAX_RATE = { '10': 0.1, '8': 0.08 };
const taxRound = v => E.currency === 'JPY' ? Math.floor(v + 1e-9) : Math.round(v * 100) / 100;
const hasItemAmounts = () => readItems().some(i => i.subtotal > 0);
/** 依品項小計（各自可標 10%／8% 未稅）或「稅前金額 × 稅率」算出含稅總額 */
function taxCalc() {
  const items = readItems().filter(i => i.subtotal > 0);
  if (items.length) {
    const g = { in: 0, '10': 0, '8': 0 };
    items.forEach(i => { g[i.tax || 'in'] += i.subtotal; });
    const t10 = taxRound(g['10'] * 0.1), t8 = taxRound(g['8'] * 0.08);
    const base = Math.round((g.in + g['10'] + g['8']) * 100) / 100;
    return { auto: true, base, t10, t8, tax: t10 + t8, total: Math.round((base + t10 + t8) * 100) / 100 };
  }
  if (E.tax !== 'in') {
    const base = E.taxBase || 0, tax = taxRound(base * TAX_RATE[E.tax]);
    return { auto: false, base, t10: E.tax === '10' ? tax : 0, t8: E.tax === '8' ? tax : 0, tax, total: Math.round((base + tax) * 100) / 100 };
  }
  return null;
}
/** 實際要記的金額（含稅） */
function entryAmount() {
  if (E.type === '支出' && E.tax !== 'in' && !hasItemAmounts()) { const c = taxCalc(); return c ? c.total : 0; }
  return parseAmt($('#e-amount').value);
}
function setTaxUI() {
  $$('#e-tax [data-tx]').forEach(b => b.classList.toggle('on', b.dataset.tx === E.tax));
}
function applyTotals() {
  const info = $('#e-taxInfo'); if (!info) return;
  const c = E.type === '支出' ? taxCalc() : null;
  const field = $('#e-amount'), focused = document.activeElement === field;
  const m = v => money(v, E.currency);
  const parts = c ? [c.t10 ? `10% ${m(c.t10)}` : '', c.t8 ? `8% ${m(c.t8)}` : ''].filter(Boolean).join('・') : '';
  if (c && c.auto) {
    if (!E.totalManual) { field.value = c.total; }
    info.innerHTML = E.totalManual
      ? `總額為手動輸入（品項合計含稅 ${m(c.total)}）・<a href="#" id="e-reauto">改回自動加總</a>`
      : `依品項小計自動加總${c.tax ? `：小計 ${m(c.base)} ＋ 稅 ${m(c.tax)}（${parts}）` : ''}`;
  } else if (c) {
    if (!focused) field.value = c.base ? c.total : '';
    info.innerHTML = c.base ? `稅前 ${m(c.base)} ＋ ${E.tax}% 稅 ${m(c.tax)} ＝ <b>${m(c.total)}</b>` : `輸入稅前金額，自動加上 ${E.tax}% 稅`;
  } else info.innerHTML = '';
  if ($('#e-reauto')) $('#e-reauto').onclick = ev => { ev.preventDefault(); E.totalManual = false; applyTotals(); };
  updateConv(); updInst();
}
function onTaxBtn(v) {
  const items = hasItemAmounts();
  if (document.activeElement === $('#e-amount')) { if (E.tax !== 'in' && !items) E.taxBase = parseAmt($('#e-amount').value) || 0; $('#e-amount').blur(); }
  if (!items) {
    const cur = parseAmt($('#e-amount').value) || 0;
    if (E.tax === 'in') E.taxBase = cur;                 // 原本輸入的金額當成稅前
    if (v === 'in') $('#e-amount').value = E.taxBase || ''; // 改回税込：金額回到原本輸入的數字
  } else {
    $$('#e-items .i-t').forEach(b => setItemTax(b, v === 'in' ? '' : v));
    E.totalManual = false;
  }
  E.tax = v; setTaxUI();
  if (v === 'in' && !items) { $('#e-taxInfo').innerHTML = ''; updateConv(); updInst(); }
  else applyTotals();
  renderSplit();
}
function onAmountInput() {
  if (E.type === '支出' && E.tax !== 'in' && !hasItemAmounts()) { E.taxBase = parseAmt($('#e-amount').value) || 0; applyTotals(); renderSplit(); return; }
  if (hasItemAmounts()) { E.totalManual = true; const info = $('#e-taxInfo'); const c = taxCalc(); if (c) info.innerHTML = `總額為手動輸入（品項合計含稅 ${money(c.total, E.currency)}）・<a href="#" id="e-reauto">改回自動加總</a>`; if ($('#e-reauto')) $('#e-reauto').onclick = ev => { ev.preventDefault(); E.totalManual = false; applyTotals(); }; }
  updateConv(); renderSplit(); updInst();
}
/** 依品項分類拆分：總額（含稅、折扣）依各分類小計比例分配，最後一筆吸收尾差 */
function splitPlan(total, items) {
  const g = {};
  const allPx = E.px;
  items.forEach(it => { const c = it.category || E.category, px = !allPx && !!it.proxy, k = c + (px ? '|代購' : ''); (g[k] = g[k] || { category: c, proxy: px, sum: 0, items: [] }); g[k].sum += it.subtotal; g[k].items.push(it); });
  const groups = Object.values(g).sort((a, b) => b.sum - a.sum);
  const S0 = groups.reduce((a, x) => a + x.sum, 0);
  if (groups.length < 2 || !(S0 > 0) || !(total > 0)) return null;
  const r2 = v => E.currency === 'JPY' ? Math.round(v) : Math.round(v * 100) / 100;
  let used = 0;
  groups.forEach((x, i) => { x.amount = i === groups.length - 1 ? r2(total - used) : r2(total * x.sum / S0); used += x.amount; });
  return groups;
}
function renderSplit() {
  const el = $('#e-split');
  if (!el) return;
  const plan = E.type === '支出' ? splitPlan(entryAmount(), readItems()) : null;
  el.classList.toggle('hidden', !plan);
  if (plan) el.innerHTML = `<div class="split-h">${icon('list')}這張收據會依分類${plan.some(x => x.proxy) ? '／代購' : ''}拆成 ${plan.length} 筆</div>` +
    plan.map(x => `<div class="split-r"><span>${catInfo('支出', x.category).icon} ${esc(x.category)}${x.proxy ? ' <span class="badge proxy">代購</span>' : ''} <small class="faint">${x.items.length} 項</small></span><b class="num">${money(x.amount, E.currency)}</b></div>`).join('') +
    `<div class="split-f">稅金與折扣依比例分攤，各筆會標示為同一張收據</div>`;
}
function showStoreExtra() { $('#e-storeExtra').classList.toggle('hidden', !$('#e-store').value.trim()); }

function openEntry(o) {
  o = o || {};
  resetEntry(); fillAccSelects();
  setCurrency('JPY');
  setType(o.type || '支出');
  if (!o.tx && !o.receipt && REG() === 'tw') {
    // 台灣區：預設台幣、台灣的現金或銀行帳戶
    const tw = visibleAccounts().filter(a => accRegion(a) === 'tw' && a.type !== '貸款');
    const a = tw.find(x => x.type === '現金') || tw.find(x => x.type === '銀行') || tw[0];
    if (a) { $('#e-acc').value = a.name; onAccChange(); }
    setCurrency('TWD');
  }
  if (o.category) { E.category = o.category; renderCats(); if (E.type === '振替') applyPreset(); }
  if (o.tx) {
    const t = o.tx;
    Object.assign(E, { editId: t.id, source: t.source || '手動', placeId: t.placeId || '', createdAt: t.createdAt || null, wasPending: !!t._pending });
    setType(t.type); E.category = t.category; renderCats();
    $('#e-acc').value = t.account; if (t.toAccount) $('#e-to').value = t.toAccount;
    $('#e-amount').value = t.original; $('#e-date').value = t.date; $('#e-toAmt').value = t.toAmount && Number(t.toAmount) !== Number(t.original) ? t.toAmount : '';
    $('#e-store').value = t.store || ''; $('#e-addr').value = t.storeAddress || ''; $('#e-phone').value = t.storePhone || ''; $('#e-note').value = t.note || '';
    $('#e-sub').value = t.sub || ''; E.group = t.group || '';
    $('#e-unit').value = t.unitPrice || ''; $('#e-liters').value = t.liters || ''; $('#e-odo').value = t.odo || ''; $('#e-trip').checked = !!t.trip; E.tripId = t.trip && t.trip !== '1' ? t.trip : ''; $('#e-tripSel').innerHTML = ''; setInst(t.inst); E.px = isProxy(t); $('#e-px').checked = E.px; $('#e-pxRow').classList.toggle('on', E.px); E.dailyTouched = !!t.excl; $('#e-daily').checked = !isExcluded(Object.assign({}, t, { trip: '', proxy: '' })); onTripChange();
    E.totalManual = true; (t.items || []).forEach(addItemRow); E.totalManual = true; applyTotals();
    setCurrency(t.currency || 'JPY'); onAccChange();
  }
  if (o.copy) {
    // 複製：內容都帶好，當成新的一筆，日期改成今天
    Object.assign(E, { editId: null, createdAt: null, wasPending: false, group: '', source: '手動' });
    $('#e-date').value = today();
  }
  if (o.receipt) fillReceipt(o.receipt, o.draftId);
  if (o.date) $('#e-date').value = o.date;
  if (o.account && accMap()[o.account]) { $('#e-acc').value = o.account; onAccChange(); }
  if (o.trip) { $('#e-trip').checked = true; onTripChange(); }
  if (o.sub != null) $('#e-sub').value = o.sub;
  fillSubList(); renderSplit(); onCatChange();
  showStoreExtra();
  $('#e-save').innerHTML = icon('check') + (E.editId ? '更新' : '儲存');
  $('#e-del').classList.toggle('hidden', !E.editId);
  openSheet('entry');
  if (!o.tx && !o.receipt) setTimeout(() => $('#e-amount').focus(), 350);
}
/** 收據建議的付款帳戶：AI 建議的 → 同類型裡最常用的 */
// ---------- 收據 → 付款帳戶（卡號末 4 碼 → 付款方式關鍵字 → 預設帳戶）----------
const splitTags = v => String(v || '').split(/[,、，\n]+/).map(x => x.trim()).filter(Boolean);
const last4Of = a => splitTags(a.last4).map(x => x.replace(/\D/g, '')).filter(x => x.length === 4);
/** 內建的付款方式關鍵字（帳戶名稱含楽天／PayPay 的信用卡） */
function builtinKeys(a) {
  if (!a || a.type !== '信用卡') return [];
  if (/楽天|樂天|rakuten/i.test(a.name)) return ['楽天ペイ', '楽天Pay', 'Rakuten Pay', 'R Pay', '楽天カード', '楽天SP'];
  if (/paypay/i.test(a.name)) return ['PayPay', 'ペイペイ'];
  return [];
}
const payKeysOf = a => splitTags(a.payKeys).concat(builtinKeys(a));
const normKey = x => norm(x).replace(/[\s・･\-－]/g, '');
function defaultPayAccount(cur) {
  const am = accMap(), vis = visibleAccounts();
  if (cur === 'TWD') { const tw = vis.find(a => a.type === '現金' && a.currency === 'TWD'); if (tw) return tw.name; }
  if (S.prefs.defaultPay && am[S.prefs.defaultPay]) return S.prefs.defaultPay;
  const c = vis.find(a => /cash in my pocket/i.test(a.name)) || vis.find(a => a.type === '現金' && a.currency === 'JPY') || vis.find(a => a.type === '現金');
  return c ? c.name : (vis[0] ? vis[0].name : '');
}
/** 這張收據該記到哪個帳戶，回傳 { name, why } */
function matchReceiptAccount(r) {
  const vis = visibleAccounts();
  if (S.pickAcc && accMap()[S.pickAcc]) return { name: S.pickAcc, why: '你指定的帳戶' };
  const l4 = (String(r.cardLast4 || '').match(/\d{4}(?!.*\d)/) || [''])[0];
  if (l4) { const a = vis.find(x => last4Of(x).includes(l4)); if (a) return { name: a.name, why: `卡號末 4 碼 ${l4}` }; }
  // 付款方式原文優先，其次備註、店名（舊版後端沒有 paymentText）
  const texts = [r.paymentText, r.note, r.store].map(normKey).filter(Boolean);
  let best = null;
  vis.forEach(a => payKeysOf(a).forEach(k => {
    const nk = normKey(k); if (!nk) return;
    // 很短的關鍵字（例：iD）只比對付款方式欄位，而且要是完整的一個詞，避免店名裡剛好有這兩個字
    const pt = normKey(r.paymentText);
    const at = nk.length <= 2 ? (pt && norm(r.paymentText).split(/[^a-z0-9ぁ-んァ-ヶ一-龠]+/).includes(nk) ? 0 : -1) : texts.findIndex(t => t.includes(nk));
    if (at < 0) return;
    const score = (3 - at) * 100 + nk.length;           // 付款方式欄位 > 備註 > 店名；關鍵字越長越準
    if (!best || score > best.score) best = { name: a.name, why: `付款方式「${k}」`, score };
  }));
  if (best) return best;
  return { name: defaultPayAccount(r.currency), why: '沒有對應的卡號或付款方式，使用預設帳戶' };
}
function receiptAccount(r) { return matchReceiptAccount(r).name; }
function fillReceipt(r, draftId) {
  E.draftId = draftId || null; E.source = '收據AI';
  $('#e-later').classList.toggle('hidden', !E.draftId);
  setType('支出');
  E.category = management.category(r.store) || r.category; renderCats();
  { const m = matchReceiptAccount(r); if (m.name) $('#e-acc').value = m.name; E.accWhy = m.why; }
  setCurrency(r.currency || 'JPY');
  $('#e-amount').value = r.total || '';
  $('#e-date').value = r.date || today();
  $('#e-store').value = r.store || ''; $('#e-addr').value = r.storeAddress || ''; $('#e-phone').value = r.storePhone || '';
  const note = []; if (r.discount) note.push('折扣 ' + money(r.discount, r.currency)); if (r.tax) note.push('稅 ' + money(r.tax, r.currency)); if (r.note) note.push(r.note);
  $('#e-note').value = note.join('｜');
  $('#e-items').innerHTML = ''; E.totalManual = true; (r.items || []).forEach(addItemRow); E.totalManual = true; applyTotals();
  onAccChange(); showStoreExtra();
  if (E.accWhy) { const h = $('#e-tHint'); h.textContent = (h.textContent ? h.textContent + '　' : '') + '付款帳戶：' + E.accWhy; h.classList.remove('hidden'); }
  $('#e-sub').value = r.sub || '';
  if (r.fuel) { $('#e-unit').value = r.fuel.unitPrice || ''; $('#e-liters').value = r.fuel.liters || ''; }
  onCatChange();
  if (E.silent) return;
  if (r.fuel) { setTimeout(() => { $('#e-odo').scrollIntoView({ block: 'center' }); $('#e-odo').focus(); }, 400); return toast('加油收據：已記到汽車。請填目前里程來計算油耗', 4000); }
  const pl = splitPlan(r.total, readItems());
  toast(pl ? `辨識完成：品項分屬 ${pl.length} 個分類，會拆成 ${pl.length} 筆` : '辨識完成，請確認內容', 3000);
}
async function saveEntry(opt) {
  const silent = !!(opt && opt.silent === true);
  const amount = entryAmount();
  if (!(amount > 0)) { if (!silent) toast('請輸入金額'); return false; }
  const am = accMap(); const account = $('#e-acc').value; const toAccount = E.type === '振替' ? $('#e-to').value : '';
  if (!am[account]) { if (silent) return false; $('#e-acc').focus(); toast('請選擇付款帳戶'); return false; }
  if (E.type === '振替' && (!am[toAccount] || toAccount === account)) { if (!silent) toast('轉出與轉入帳戶不能相同'); return false; }
  const date = $('#e-date').value || today();
  const needRate = E.currency === 'TWD' || am[account].currency === 'TWD' || (toAccount && am[toAccount].currency === 'TWD');
  $('#e-save').disabled = true;
  let r = { rate: 1 };
  if (needRate) r = await getRate(date);
  // Richart 等：日幣消費另外記下當天匯率換算的台幣
  const twdOn = E.type !== '振替' && E.currency === 'JPY' && wantsTwd(am[account]);
  const tr = twdOn ? await getRate(date) : null;
  const inst = E.type === '支出' && am[account].type === '信用卡' ? (Number($('#e-inst').value) || 0) : 0;
  const toAmount = parseAmt($('#e-toAmt').value) || '';
  const items = E.type === '支出' ? readItems() : [];
  let trip = E.type !== '振替' && $('#e-trip').checked ? '1' : '';
  if (trip) {
    const sv = $('#e-tripSel').value;
    if (sv === '__new') {
      const name = $('#e-tnName').value.trim(), f = $('#e-tnFrom').value, t2 = $('#e-tnTo').value || f;
      if (!name) { if (!silent) { toast('請填出差名稱'); $('#e-tnName').focus(); } return false; }
      const nt = { id: newId(), name, start: f <= t2 ? f : t2, end: f <= t2 ? t2 : f, note: '' };
      await saveTrip(nt); trip = nt.id;
    } else if (sv) trip = sv;
  }
  const defEx = defaultExcluded({ category: E.category, sub: $('#e-sub').value, note: $('#e-note').value, store: $('#e-store').value });
  const wantEx = E.type !== '振替' && !trip && !$('#e-daily').checked;
  const excl = E.type === '振替' || trip ? '' : wantEx === defEx ? '' : (wantEx ? '1' : '0');
  const base = {
    date, type: E.type, currency: E.currency, rate: needRate ? r.rate : 1, rateEstimated: !!r.est,
    account, toAccount, toAmount: E.type === '振替' ? toAmount : '', sub: $('#e-sub').value.trim(), trip, excl,
    ...(E.type === '支出' && E.category === '汽車' && carGroupName($('#e-sub').value) === '加油'
      ? { liters: parseAmt($('#e-liters').value) || 0, unitPrice: parseAmt($('#e-unit').value) || 0, odo: parseAmt($('#e-odo').value) || 0 } : { liters: 0, unitPrice: 0, odo: 0 }),
    store: E.type === '振替' ? '' : $('#e-store').value.trim(), storeAddress: $('#e-addr').value.trim(), storePhone: $('#e-phone').value.trim(), placeId: E.placeId,
    note: $('#e-note').value.trim(), source: E.source, createdAt: E.createdAt || Date.now(),
  };
  const mk = (id, amt, category, its, group, px) => Object.assign({}, base, {
    proxy: E.type !== '振替' && (E.px || px) ? '1' : '',
    id, original: amt, jpy: E.currency === 'JPY' ? amt : Math.round(amt * r.rate), category, items: its, group: group || '',
    inst: inst > 1 ? inst : 0, twd: tr && !tr.est ? twdOf(amt, tr.rate) : 0,
  });
  const plan = E.type === '支出' ? splitPlan(amount, items) : null;
  let txs;
  if (plan) {
    const firstId = E.editId || newId();
    const group = E.group || 'G' + firstId;
    txs = plan.map((x, i) => mk(i === 0 ? firstId : newId(), x.amount, x.category, x.items, group, x.proxy));
  } else {
    const cat = items.length && items.every(it => it.category === items[0].category) ? items[0].category : E.category;
    txs = [mk(E.editId || newId(), amount, cat, items, E.group, items.length && items.every(it => it.proxy))];
  }
  const bSnap = budgetSnap(txs);
  try {
    for (let i = 0; i < txs.length; i++) await localSaveTx(txs[i], i === 0 && !!E.editId && !E.wasPending);
    if (E.draftId) { await DB.del('drafts', E.draftId); await reload(); }
    if (E.source === '手動') { S.prefs.lastAcc = S.prefs.lastAcc || {}; S.prefs.lastAcc[E.type] = account; persist('prefs'); }
    $('#e-save').disabled = false;
    if (silent) return true;
    closeSheet('entry');
    toast(`✓ 已記錄 ${money(amount, E.currency)}${txs.length > 1 ? `（拆成 ${txs.length} 筆）` : ''}${trip ? '・出差' : ''}${txs.some(x => x.proxy) ? '・代購' : ''}${navigator.onLine ? '' : '（離線，稍後同步）'}`);
    renderPage(); renderSync();
    sync(); showBudgetAlert(bSnap);
    const left = multiLeft();
    if (E.draftId && left.length) setTimeout(openMulti, 500);
    else if (E.draftId && S.drafts.length) setTimeout(() => openDraft(S.drafts[0]), 600);
  } catch (e) { if (!silent) toast('儲存失敗：' + e.message); $('#e-save').disabled = false; return false; }
  $('#e-save').disabled = false;
  return true;
}

// ---------- 拍收據（照片只在記憶體）----------
/** dock 中間：AI 辨識（拍照／剪貼簿貼上／選擇截圖）。長按改成手動記帳 */
function aiMenu(clip) {
  if (!canOnline() && !S.prefs.queuePhotos) return toast(navigator.onLine ? '請先到設定連線 Google 試算表' : '離線中：長按中間的按鈕可以手動記帳', 3500);
  closeSheet('detail');
  if (!clip) S.pickAcc = '';
  const showClip = !!clip || canClipRead();
  openSheet('detail', 'AI 辨識', `<div class="hint" style="margin:2px 4px 4px">收據、網購截圖、銀行或信用卡明細都可以。</div>
    <div class="ai-grid">
      <button data-ai="cam">${icon('camera')}拍照</button>
      ${showClip ? `<button data-ai="clip" class="${clip ? 'hot' : ''}">${clip ? `<span class="thumb" style="background-image:url('${URL.createObjectURL(clip.files[0])}')"></span>` : ''}${icon('copy')}剪貼簿貼上</button>` : ''}
      <button data-ai="pick">${icon('image')}選擇截圖</button>
      <button data-ai="csv">${icon('doc')}明細・對帳<small style="display:block;font-size:11px;font-weight:500;opacity:.7">CSV・PDF・Suica</small></button>
    </div>
    <div class="form-group"><div class="frow"><label>記到帳戶</label><select id="ai-acc"><option value="">自動判斷（依收據的卡號、付款方式）</option>${visibleAccounts().map(a => `<option value="${esc(a.name)}" ${a.name === S.pickAcc ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div></div>
    <div class="hint" style="text-align:center">明細檔：信用卡／銀行 CSV 會和已記的紀錄比對補上漏記；IC 卡 CSV 與モバイルSuica PDF 直接匯入，不用 AI。長按 AI 按鈕可以直接手動記帳。</div>`);
  $('#ai-acc').onchange = () => { S.pickAcc = $('#ai-acc').value; };
  $$('#d-body [data-ai]').forEach(b => b.onclick = () => {
    S.pickAcc = $('#ai-acc').value;
    S.batchTarget = S.pickAcc || null;
    closeSheet('detail');
    if (b.dataset.ai === 'csv') return startReconcile(S.pickAcc || undefined);
    if (b.dataset.ai === 'clip') return clip ? handleReceiptFiles(clip.files) : pasteFromClipboard();
    $(b.dataset.ai === 'cam' ? '#f-cam' : '#f-pick').click();
  });
  if (!clip) peekClipboard().then(p => { if (p && $('#sh-detail').classList.contains('on') && $('#d-body [data-ai]')) aiMenu(p); });
}
// ---------- 左右滑動切換頁面（手機）：分析 ← 明細 ← 首頁 → 汽車（手指往右滑＝明細） ----------
const PAGES = { ana: ['分析', 'chart'], list: ['明細', 'list'], home: ['首頁', 'home'], car: ['汽車', 'car'], inv: ['資產', 'trend'] };
const DEF_ORDER = ['ana', 'list', 'home', 'car', 'inv'];
let SWIPE_ORDER = DEF_ORDER.slice();
function pageOrder(l) {
  const o = [...new Set(((l || getLook()).order || []).filter(k => PAGES[k]))];
  DEF_ORDER.forEach(k => { if (!o.includes(k)) o.push(k); });   // 新增的頁面接在最後
  return o;
}
/** 底部 dock：跟左右滑動換頁同一個順序（設定 → 外觀 → 頁面順序） */
function renderDock() {
  SWIPE_ORDER = pageOrder();
  const bar = $('#tabbar'); if (!bar) return;
  const cur = S && S.page === 'rep' ? 'ana' : (S && S.page) || 'home';
  bar.innerHTML = SWIPE_ORDER.map(k => `<button data-tab="${k}" class="${k === cur ? 'on' : ''}">${icon(PAGES[k][1])}${PAGES[k][0]}</button>`).join('');
}
function pageSlide(to, dir) {
  // dir: 1 = 新頁面從右邊進來（往左滑），-1 = 從左邊進來
  const cur = $('.page.active');
  const done = () => {
    if (cur) { cur.style.transition = ''; cur.style.transform = ''; cur.style.opacity = ''; }
    go(to);
    const pg = $('#pg-' + to); if (!pg) return;
    pg.style.transition = 'none'; pg.style.transform = `translate3d(${dir * 42}%,0,0)`; pg.style.opacity = '.35';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      pg.style.transition = 'transform .32s cubic-bezier(.22,.9,.24,1), opacity .26s ease-out';
      pg.style.transform = 'translate3d(0,0,0)'; pg.style.opacity = '1';
      setTimeout(() => { pg.style.transition = ''; pg.style.transform = ''; pg.style.opacity = ''; }, 340);
    }));
  };
  if (!cur) return done();
  cur.style.transition = 'transform .16s cubic-bezier(.4,0,1,1), opacity .16s';
  cur.style.transform = `translate3d(${-dir * 38}%,0,0)`; cur.style.opacity = '0';
  setTimeout(done, 150);
}
function goHome() {
  if (S.page === 'home') return window.scrollTo({ top: 0, behavior: 'smooth' });
  const i = SWIPE_ORDER.indexOf(S.page === 'rep' ? 'ana' : S.page);
  pageSlide('home', i >= 0 && i < 1 ? 1 : -1);
  if (navigator.vibrate) try { navigator.vibrate(8); } catch (e) {}
}
function bindSwipePages() {
  let st = null, two = null;
  const blocked = t => {
    if (isWide()) return true;
    if ($$('.sheet.on, .drawer.on').length || $('#accScroll.reorder')) return true;
    return !!t.closest('.hscroll, .chips, .seg, .tax-seg, input, select, textarea, .tagbox, [data-noswipe], #tabbar, .cal-grid, input[type=range]');
  };
  document.addEventListener('touchstart', e => {
    // 兩指輕點：回首頁
    if (e.touches.length === 2) { st && st.el && (st.el.style.transform = ''); st = null; two = { t: Date.now(), x: e.touches[0].clientX + e.touches[1].clientX, y: e.touches[0].clientY + e.touches[1].clientY }; return; }
    if (e.touches.length !== 1) { st = null; return; }
    two = null;
    const x = e.touches[0].clientX, y = e.touches[0].clientY;
    if (x < 18 || x > innerWidth - 18 || blocked(e.target)) { st = null; return; }
    st = { x, y, t: Date.now(), lock: null, dx: 0, el: $('.page.active') };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (two && e.touches.length === 2) { const x = e.touches[0].clientX + e.touches[1].clientX, y = e.touches[0].clientY + e.touches[1].clientY; if (Math.hypot(x - two.x, y - two.y) > 30) two = null; return; }
    if (!st || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - st.x, dy = e.touches[0].clientY - st.y;
    if (!st.lock) { if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return; st.lock = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'h' : 'v'; }
    if (st.lock !== 'h') return;
    e.preventDefault();
    const cur = SWIPE_ORDER.indexOf(S.page === 'rep' ? 'ana' : S.page);
    const edge = cur < 0 || (dx > 0 && cur === 0) || (dx < 0 && cur === SWIPE_ORDER.length - 1);
    st.dx = edge ? dx * 0.25 : dx;                      // 最邊邊的頁面：橡皮筋阻力
    if (st.el) { st.el.style.transition = 'none'; st.el.style.transform = `translate3d(${st.dx}px,0,0)`; st.el.style.opacity = String(1 - Math.min(.45, Math.abs(st.dx) / innerWidth)); }
  }, { passive: false });
  const end = e => {
    if (two && !e.touches.length) { const ok = Date.now() - two.t < 350; two = null; if (ok) goHome(); return; }
    if (!st) return;
    const s0 = st; st = null;
    if (s0.lock !== 'h' || !s0.el) return;
    const dt = Math.max(1, Date.now() - s0.t), v = s0.dx / dt;
    const cur = SWIPE_ORDER.indexOf(S.page === 'rep' ? 'ana' : S.page);
    const j = cur + (s0.dx < 0 ? 1 : -1);
    const go2 = cur >= 0 && j >= 0 && j < SWIPE_ORDER.length && (Math.abs(s0.dx) > innerWidth * 0.22 || Math.abs(v) > 0.45);
    if (go2) { pageSlide(SWIPE_ORDER[j], s0.dx < 0 ? 1 : -1); return; }
    s0.el.style.transition = 'transform .28s cubic-bezier(.22,.9,.24,1), opacity .2s';
    s0.el.style.transform = 'translate3d(0,0,0)'; s0.el.style.opacity = '1';
    setTimeout(() => { s0.el.style.transition = ''; s0.el.style.transform = ''; s0.el.style.opacity = ''; }, 300);
  };
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', end, { passive: true });
  // 點兩下頁面標題也能回首頁
  let lastTap = 0;
  $('.appbar') && $('.appbar').addEventListener('click', e => { if (e.target.closest('button, a, input, select')) return; const n = Date.now(); if (n - lastTap < 320) { lastTap = 0; goHome(); } else lastTap = n; });
}
let fabLong = false;
function bindFab() {
  const b = $('#aiFab'), fab = b;
  let timer = null;
  const start = () => { fabLong = false; fab.classList.add('press'); timer = setTimeout(() => { fabLong = true; fab.classList.remove('press'); if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) {} openEntry(); }, 450); };
  const stop = () => { clearTimeout(timer); fab.classList.remove('press'); };
  b.addEventListener('touchstart', start, { passive: true });
  b.addEventListener('touchend', stop); b.addEventListener('touchcancel', stop); b.addEventListener('touchmove', stop, { passive: true });
  b.addEventListener('mousedown', e => { if (e.button === 0 && !isTouch()) start(); });
  b.addEventListener('mouseup', stop); b.addEventListener('mouseleave', stop);
  b.addEventListener('contextmenu', e => e.preventDefault());
}
function startScan() {
  if (!canOnline() && !S.prefs.queuePhotos && !hasNFC()) {
    return toast(navigator.onLine ? '請先到設定連線 Google 試算表' : '離線中：請手動輸入，或在設定開啟「離線時暫存收據」', 3500);
  }
  if (!isTouch()) {
    // 電腦：剪貼簿有圖就先問要不要貼上，否則直接選檔
    return peekClipboard().then(p => p ? scanChooser(p) : $('#f-pick').click());
  }
  scanChooser(null);
  peekClipboard().then(p => { if (p && $('#sh-detail').classList.contains('on') && $('#d-body [data-sc=clip]')) scanChooser(p); });
}
function scanChooser(clip) {
  S.pickAcc = '';
  closeSheet('detail');
  const clipBtn = clip
    ? `<button class="store-item clip-hit" data-sc="clip"><span class="thumb" style="background-image:url('${URL.createObjectURL(clip.files[0])}')"></span><div><b>偵測到剪貼簿有${clip.files.length > 1 ? ` ${clip.files.length} 張` : ''}截圖</b><small>直接貼上辨識</small></div></button>`
    : canClipRead() ? `<button class="store-item" data-sc="clip"><div class="ico">${icon('copy')}</div><div><b>從剪貼簿貼上</b><small>剛截的圖、在相簿按了「拷貝」的圖片</small></div></button>` : '';
  openSheet('detail', 'AI 辨識', `<div class="hint" style="margin:6px 4px 14px">AI 會自動判斷內容：一筆消費會打開記帳畫面；多筆明細（IC 卡履歷、信用卡明細）會列出來讓你勾選匯入。可以一次選多張收據，會各自記成一筆。</div>
    <div class="form-group">${clipBtn}
      <button class="store-item" data-sc="cam"><div class="ico">${icon('camera')}</div><div><b>拍照</b><small>紙本收據、發票、帳單</small></div></button>
      <button class="store-item" data-sc="pick"><div class="ico">${icon('image')}</div><div><b>選擇截圖・圖片・PDF</b><small>可一次選多張。網購訂單、付款完成畫面、電子收據</small></div></button>
      ${hasNFC() ? `<button class="store-item" data-sc="nfc"><div class="ico">${icon('nfc')}</div><div><b>感應 IC 卡</b><small>Suica・PASMO・ICOCA・Kitaca 等實體卡，貼近 iPhone 上緣直接讀取最近 20 筆</small></div></button>` : ''}
      <button class="store-item" data-sc="pick"><div class="ico">${icon('train')}</div><div><b>IC 卡履歷截圖</b><small>Apple Wallet／モバイルSuica／PASMO 的利用履歷</small></div></button>
      <button class="store-item" data-sc="stmt"><div class="ico">${icon('doc')}</div><div><b>信用卡明細比對</b><small>CSV・PDF・截圖，跟現有紀錄比對，補上漏記的</small></div></button>
    </div>`);
  $$('#d-body [data-sc]').forEach(b => b.onclick = () => {
    closeSheet('detail');
    if (b.dataset.sc === 'clip') return clip ? handleReceiptFiles(clip.files) : pasteFromClipboard();
    if (b.dataset.sc === 'stmt') return startReconcile(); if (b.dataset.sc === 'nfc') return readICCard();
    $(b.dataset.sc === 'cam' ? '#f-cam' : '#f-pick').click();
  });
}
function readB64(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = () => rej(new Error('無法讀取檔案'));
    r.readAsDataURL(file);
  });
}
function compress(file, maxSide, q) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const d = c.toDataURL('image/jpeg', q).split(',')[1]; c.width = c.height = 0; res(d);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('無法讀取照片（格式不支援）')); };
    img.src = url;
  });
}
// ---------- 相機連拍：拍完一張可以再拍，最後一起辨識（各自一筆，或合併成同一張長收據）----------
S.shots = [];
function onCam(e) {
  const f = (e.target.files || [])[0];
  e.target.value = '';
  if (!f) return;
  if (!$('#shot-go')) S.shots = [];
  S.shots.push(f);
  openShots();
}
function openShots() {
  const n = S.shots.length;
  if (!n) { closeSheet('detail'); return; }
  let mode = 'sep'; try { mode = localStorage.getItem('kakeibo-shotMode') || 'sep'; } catch (e) {}
  const urls = S.shots.map(f => URL.createObjectURL(f));
  const h = `<div class="shots">${urls.map((u, i) => `<div class="shot" style="background-image:url('${u}')"><b>${i + 1}</b><button data-shot-del="${i}" aria-label="刪除第 ${i + 1} 張">${icon('x')}</button></div>`).join('')}
      <button class="shot add" id="shot-more">${icon('camera')}<span>再拍一張</span></button></div>
    ${n > 1 ? `<div class="seg shot-mode" id="shot-mode"><button data-m="sep" class="${mode === 'sep' ? 'on' : ''}">每張各記一筆</button><button data-m="one" class="${mode === 'one' ? 'on' : ''}">同一張長收據</button></div>
    <div class="hint" id="shot-hint"></div>` : `<div class="hint">收據太長拍不完、或有好幾張收據，可以按「再拍一張」繼續拍。</div>`}
    <button class="btn" id="shot-go">${icon('sparkles')}<span>開始辨識</span></button>`;
  closeSheet('detail');
  openSheet('detail', `已拍 ${n} 張`, h);
  const setMode = m => {
    mode = m; try { localStorage.setItem('kakeibo-shotMode', m); } catch (e) {}
    $$('#shot-mode button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    if ($('#shot-hint')) $('#shot-hint').textContent = m === 'one' ? `${n} 張照片合併成一筆，請依收據由上到下的順序拍（上下重疊一點沒關係，重複的品項只算一次）。` : `${n} 張收據各自辨識、各自記成一筆。`;
    $('#shot-go span').textContent = n === 1 ? '開始辨識' : m === 'one' ? `合併辨識成一筆` : `辨識 ${n} 張收據`;
  };
  setMode(n > 1 && mode === 'one' ? 'one' : 'sep');
  $$('#shot-mode button').forEach(b => b.onclick = () => setMode(b.dataset.m));
  $$('#d-body [data-shot-del]').forEach(b => b.onclick = () => { S.shots.splice(+b.dataset.shotDel, 1); urls.forEach(u => URL.revokeObjectURL(u)); openShots(); });
  $('#shot-more').onclick = () => { if (S.shots.length >= 8 && mode === 'one') return toast('一張長收據最多 8 張照片'); $('#f-cam').click(); };
  $('#shot-go').onclick = () => {
    const fs = S.shots.slice(); S.shots = [];
    urls.forEach(u => URL.revokeObjectURL(u));
    closeSheet('detail');
    if (fs.length === 1) handleReceiptFile(fs[0]);
    else if (mode === 'one') handleReceiptFile(fs[0], fs.slice(1, 8));
    else handleReceiptFiles(fs);
  };
}
async function onPhoto(e) {
  const fs = [...(e.target.files || [])];
  e.target.value = '';
  if (fs.length) handleReceiptFiles(fs);
}

// ---------- 一次多張收據：各自辨識、各自成為一筆（或依分類拆成多筆）----------
S.multi = null;
function multiLeft() { return S.multi ? S.drafts.filter(d => S.multi.ids.includes(d.id)) : []; }
async function handleReceiptFiles(files) {
  files = [...files].filter(f => f && (f.type === 'application/pdf' || /^image\//.test(f.type)));
  if (!files.length) return toast('請使用圖片或 PDF');
  if (files.length === 1) return handleReceiptFile(files[0]);
  if (!canOnline() && !S.prefs.queuePhotos) return toast(navigator.onLine ? '請先到設定連線 Google 試算表' : '離線中：請手動輸入，或在設定開啟「離線時暫存收據」', 3500);
  if (files.length > 20) { toast('一次最多 20 張，先處理前 20 張', 3000); files = files.slice(0, 20); }
  const n = files.length, errs = [], imgs = [];
  // 背景辨識：不擋畫面，提示條顯示進度；完成後自動打開確認清單，或在忙別的時用提示通知
  const pill = aiPill(`準備 ${n} 張收據`);
  for (const [i, f] of files.entries()) {
    const isPdf = f.type === 'application/pdf';
    try {
      if (isPdf && f.size > 8 * 1024 * 1024) throw new Error('PDF 太大（上限 8MB）');
      imgs.push({ i, name: f.name, mime: isPdf ? 'application/pdf' : 'image/jpeg', b64: isPdf ? await readB64(f) : await compress(f, 2000, .85) });
    } catch (e) { errs.push({ name: f.name || `第 ${i + 1} 張`, msg: e.message }); }
  }
  if (!canOnline()) { pill.done(); for (const x of imgs) await DB.put('photos', { id: newId(), b64: x.b64, mime: x.mime, created: Date.now() + x.i }); await reload(); renderPage(); return toast(`${imgs.length} 張已暫存，連線後自動辨識`, 3000); }
  let done = 0; const got = [];
  pill.set(`AI 辨識收據 0／${imgs.length}`);
  let k = 0;
  const worker = async () => {
    while (k < imgs.length) {
      const x = imgs[k++];
      try {
        const r = await api('analyzeReceipt', { image: x.b64, mimeType: x.mime }, 150000);
        const id = newId() + '-' + x.i;
        await DB.put('drafts', { id, result: r, created: Date.now() + x.i, name: x.name });
        got.push({ i: x.i, id });
      } catch (e) { errs.push({ name: x.name || `第 ${x.i + 1} 張`, msg: e.message }); }
      x.b64 = null;
      pill.set(`AI 辨識收據 ${++done}／${imgs.length}`);
    }
  };
  await Promise.all([worker(), worker()]);
  pill.done();
  await reload(); renderPage();
  const show = () => { S.multi = { ids: got.sort((a, b) => a.i - b.i).map(x => x.id), errs }; openMulti(); };
  const busyNow = $$('.sheet.on').length || $('#dlg').classList.contains('on') || document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (busyNow) toastAct(`${got.length} 張收據辨識完成${errs.length ? `（${errs.length} 張失敗）` : ''}`, '查看', show, 10000);
  else show();
}
function openMulti() {
  if (!S.multi) return;
  const ds = multiLeft();
  const recs = ds.filter(d => !(d.result && d.result.docType === 'list'));
  const lists = ds.filter(d => d.result && d.result.docType === 'list');
  const errs = S.multi.errs || [];
  if (!ds.length && !errs.length) { S.multi = null; return; }
  const row = d => {
    const r = d.result || {};
    const cat = r.fuel ? '汽車' : (cats('支出').some(c => c.name === r.category) ? r.category : '其他');
    const acc = receiptAccount(r);
    const items = (r.items || []).map(it => Object.assign({ subtotal: Number(it.subtotal) || 0 }, it, { category: cats('支出').some(c => c.name === it.category) ? it.category : cat }));
    const pl = splitPlan(Number(r.total) || 0, items);
    return `<div class="mr"><input type="checkbox" checked data-mc="${d.id}" ${acc && r.total > 0 ? '' : 'disabled'}>
      <div class="ico" style="background:${hashTint(cat)}">${catInfo('支出', cat).icon}</div>
      <div class="nm" data-mo="${d.id}"><b>${esc(r.store || '（未辨識店名）')}</b><small>${r.date ? fmtMD(r.date) : '日期待確認'}・${esc(cat)}${pl ? `・拆成 ${pl.length} 筆` : ''}・${acc ? esc(acc) : '<span class="exp">請選帳戶</span>'}</small></div>
      <div class="v num">${r.total > 0 ? money(r.total, r.currency || 'JPY') : '<span class="exp">金額?</span>'}<small>${(r.items || []).length} 項</small></div>
      <button class="mr-del" data-mdel="${d.id}" aria-label="刪除這張">${icon('trash')}</button></div>`;
  };
  let h = !recs.length ? '' : `<div class="hint" style="margin:4px 4px 12px">每張收據各記成一筆（品項分屬不同分類時會再拆開）。點店名可以先打開修改再儲存，右邊垃圾桶可以刪掉不要的。</div>
    <div class="form-group"><div class="frow"><label>付款帳戶</label><select id="mr-acc"><option value="">每張自動判斷</option>${visibleAccounts().map(a => `<option value="${esc(a.name)}" ${a.name === S.pickAcc ? 'selected' : ''}>全部記到 ${esc(a.name)}</option>`).join('')}</select></div></div>`;
  if (recs.length) h += `<div class="form-group">${recs.map(row).join('')}</div>`;
  if (lists.length) h += `<div class="set-h">明細清單（逐張確認）</div><div class="form-group">${lists.map(d => `<div class="mr-list"><button class="store-item" data-mo="${d.id}"><div class="ico">${icon(d.result.listType === 'ic_card' ? 'train' : 'doc')}</div><div><b>${esc(d.result.accountName || (d.result.listType === 'ic_card' ? 'IC 卡履歷' : d.result.listType === 'card' ? '信用卡明細' : d.result.listType === 'bank' ? '銀行明細' : '明細清單'))}</b><small>${(d.result.transactions || []).length} 筆・${fmtMD(new Date(d.created).toISOString().slice(0, 10))} 辨識・點此確認</small></div></button><button class="mr-del" data-mdel="${d.id}" aria-label="刪除">${icon('trash')}</button></div>`).join('')}</div>`;
  if (errs.length) h += `<div class="set-h">無法辨識</div><div class="form-group">${errs.map(e => `<div class="mr err" style="grid-template-columns:38px 1fr"><div class="ico" style="background:var(--expense-soft, var(--surface-2))">${icon('alert')}</div><div class="nm"><b>${esc(e.name)}</b><small>${esc(e.msg)}</small></div></div>`).join('')}</div>`;
  if (recs.length) h += `<button class="btn" id="mr-save">${icon('check')}儲存勾選的收據</button>`;
  h += `<button class="btn sec" id="mr-later" style="margin-top:8px">${icon('clock')}稍後確認</button>`;
  closeSheet('detail');
  openSheet('detail', S.multi.pending ? `待確認（${recs.length + lists.length}）` : `多張收據（${recs.length + lists.length} 張）`, h);
  const upd = () => { const c = $$('#d-body [data-mc]:checked').length; if ($('#mr-save')) { $('#mr-save').disabled = !c; $('#mr-save').lastChild.textContent = `儲存勾選的 ${c} 張收據`; } };
  $$('#d-body [data-mc]').forEach(x => x.onchange = upd); upd();
  if ($('#mr-acc')) $('#mr-acc').onchange = () => { S.pickAcc = $('#mr-acc').value; const y = $('#d-body').scrollTop; openMulti(); $('#d-body').scrollTop = y; };
  $$('#d-body [data-mo]').forEach(b => b.onclick = () => { const d = S.drafts.find(x => x.id === b.dataset.mo); closeSheet('detail'); if (d) openDraft(d); });
  if ($('#mr-save')) $('#mr-save').onclick = saveMulti;
  $$('#d-body [data-mdel]').forEach(b => b.onclick = async e => {
    e.stopPropagation();
    if (!await askConfirm('刪除這筆辨識結果？（不會影響已記的帳）')) return;
    const y = $('#d-body').scrollTop;
    await dropDraft(b.dataset.mdel);
    S.multi.ids = S.multi.ids.filter(x => x !== b.dataset.mdel);
    if (multiLeft().length || (S.multi.errs || []).length) { openMulti(); $('#d-body').scrollTop = y; } else { closeSheet('detail'); S.multi = null; toast('待確認都處理完了'); }
  });
  $('#mr-later').onclick = () => { S.multi.errs = []; draftLater(); };
}
async function saveMulti() {
  const ids = $$('#d-body [data-mc]:checked').map(x => x.dataset.mc);
  closeSheet('detail');
  busy(true, `儲存 ${ids.length} 張收據`, '');
  let ok = 0, nTx = 0; const fail = [];
  for (const id of ids) {
    const d = S.drafts.find(x => x.id === id); if (!d) continue;
    resetEntry(); fillAccSelects(); setCurrency('JPY');
    E.silent = true;
    let good = false;
    try { fillReceipt(d.result, d.id); good = await saveEntry({ silent: true }); } catch (e) { good = false; }
    E.silent = false;
    if (good) { ok++; nTx += splitPlan(entryAmount(), readItems()) ? splitPlan(entryAmount(), readItems()).length : 1; } else fail.push(d.result.store || '一張收據');
    $('#busySub').textContent = `${ok} / ${ids.length}`;
  }
  resetEntry();
  await reload(); busy(false);
  renderPage(); renderSync(); sync();
  S.multi.errs = [];
  toast(`✓ 已記錄 ${ok} 張收據${nTx > ok ? `（共 ${nTx} 筆）` : ''}${fail.length ? `，${fail.length} 張需要手動確認` : ''}`, 3500);
  if (multiLeft().length) setTimeout(openMulti, 500); else S.multi = null;
}

// ---------- 剪貼簿截圖 ----------
const canClipRead = () => !!(navigator.clipboard && navigator.clipboard.read);
async function readClipboardImages() {
  const items = await navigator.clipboard.read();
  const files = [];
  for (const it of items) {
    const t = it.types.find(x => /^image\//.test(x));
    if (t) { const b = await it.getType(t); files.push(new File([b], 'clipboard.' + (t.split('/')[1] || 'png'), { type: t })); }
  }
  return files;
}
async function pasteFromClipboard() {
  try {
    const f = await readClipboardImages();
    if (!f.length) return toast('剪貼簿裡沒有圖片。先截圖或在相簿按「拷貝」再試一次', 3500);
    hideClipPill();
    handleReceiptFiles(f);
  } catch (e) { toast(e.name === 'NotAllowedError' ? '需要允許讀取剪貼簿才能貼上' : '無法讀取剪貼簿：' + e.message, 3500); }
}
/** 只在已經允許讀取剪貼簿的瀏覽器偵測（不會跳出詢問） */
async function peekClipboard() {
  if (!canClipRead() || !navigator.permissions || document.hidden) return null;
  try { const st = await navigator.permissions.query({ name: 'clipboard-read' }); if (st.state !== 'granted') return null; } catch (e) { return null; }
  try { const f = await readClipboardImages(); return f.length ? { files: f, sig: f.map(x => x.size + x.type).join('|') } : null; } catch (e) { return null; }
}
let clipSeen = '', clipTimer;
function hideClipPill() { $('#clipPill').classList.remove('on'); clearTimeout(clipTimer); }
async function checkClipPill() {
  if (!canOnline()) return;
  const p = await peekClipboard();
  if (!p || p.sig === clipSeen || p.sig === S.prefs.clipDismissed) return;
  clipSeen = p.sig;
  const pill = $('#clipPill');
  const th = $('.thumb', pill); if (th.dataset.u) URL.revokeObjectURL(th.dataset.u); th.dataset.u = URL.createObjectURL(p.files[0]); th.style.backgroundImage = `url('${th.dataset.u}')`;
  $('.lbl', pill).textContent = p.files.length > 1 ? `剪貼簿有 ${p.files.length} 張圖・貼上辨識` : '剪貼簿有截圖・貼上辨識';
  pill.onclick = e => {
    if (e.target.closest('.x2')) { S.prefs.clipDismissed = p.sig; persist('prefs'); return hideClipPill(); }
    hideClipPill(); S.prefs.clipDismissed = p.sig; persist('prefs'); handleReceiptFiles(p.files);
  };
  pill.classList.add('on');
  clearTimeout(clipTimer); clipTimer = setTimeout(hideClipPill, 12000);
}
/** 收據檔案（相機、選檔、拖曳、貼上共用）。照片只在記憶體中處理 */
async function handleReceiptFile(f, more) {
  more = more || [];
  const isPdf = f.type === 'application/pdf';
  if (!isPdf && !/^image\//.test(f.type)) return toast('請使用圖片或 PDF');
  if (!canOnline() && !S.prefs.queuePhotos) return toast(navigator.onLine ? '請先到設定連線 Google 試算表' : '離線中：請手動輸入，或在設定開啟「離線時暫存收據」', 3500);
  if (isPdf && f.size > 8 * 1024 * 1024) return toast('PDF 太大（上限 8MB）');
  let b64, mime = isPdf ? 'application/pdf' : 'image/jpeg';
  let extra = [];
  try {
    b64 = isPdf ? await readB64(f) : await compress(f, 2000, .85);
    for (const m of more) extra.push({ image: await compress(m, 2000, .85), mimeType: 'image/jpeg' });
  } catch (err) { return toast(err.message + (isPdf ? '' : '（HEIC 格式請改存成 JPG）'), 4000); }
  if (!canOnline()) {
    if (extra.length) return toast('離線時不能合併多張照片，請連線後再試', 3500);
    await queuePhoto(b64, mime); return;
  }
  // 背景辨識：不擋畫面，辨識中可以繼續操作；完成後自動打開，或在忙別的時用提示通知
  const intoEntry = $('#sh-entry').classList.contains('on') && !E.editId;
  const pill = aiPill(extra.length ? `AI 辨識長收據（${extra.length + 1} 張）` : 'AI 辨識收據中');
  try {
    const r = await api('analyzeReceipt', extra.length ? { image: b64, mimeType: mime, more: extra } : { image: b64, mimeType: mime }, 150000);
    pill.done();
    b64 = null; extra = null;
    if (more.length && !(r.imagesUsed > 1)) setTimeout(() => toast('後端還是舊版，只辨識了第一張。請更新 Code.gs 才能合併長收據', 5000), 600);
    if (intoEntry && $('#sh-entry').classList.contains('on') && r.docType !== 'list') return fillReceipt(r);
    // 先存成「待確認」，沒確認就關掉也不會不見
    const did = await saveDraft(r, f.name);
    const busyNow = $$('.sheet.on').length || $('#dlg').classList.contains('on') || document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    const open = () => {
      if (r.docType === 'list' && (r.listType === 'card' || r.listType === 'bank')) { closeSheet('entry'); openReconcile(r.transactions, Object.assign({}, r, { draftId: did })); }
      else if (r.docType === 'list') { closeSheet('entry'); openBatch(r, did); }
      else openEntry({ receipt: r, draftId: did });
    };
    if (busyNow) toastAct(`辨識完成：${r.docType === 'list' ? (r.transactions || []).length + ' 筆明細' : (r.store || '收據')}`, '查看', () => { if (S.drafts.some(d => d.id === did)) open(); }, 8000);
    else open();
  } catch (err) {
    pill.done();
    if (/無法連線|逾時/.test(err.message) && S.prefs.queuePhotos && !navigator.onLine) await queuePhoto(b64, mime);
    else showAIError(err.message);
  }
}
async function queuePhoto(b64, mime) {
  if (!S.prefs.queuePhotos) return toast('離線中無法辨識，請手動輸入');
  await DB.put('photos', { id: newId(), b64, mime: mime || 'image/jpeg', created: Date.now() });
  await reload(); renderPage();
  toast('已暫存，連線後自動辨識', 3000);
}
let processing = false;
async function processPhotoQueue() {
  if (processing || !canOnline()) return;
  processing = true;
  try {
    const list = await DB.all('photos');
    for (const p of list) {
      try {
        const r = await api('analyzeReceipt', { image: p.b64, mimeType: p.mime || 'image/jpeg' }, 150000);
        await DB.put('drafts', { id: p.id, result: r, created: p.created });
        await DB.del('photos', p.id);
      } catch (e) {
        if (!/無法連線|逾時/.test(e.message)) { await DB.del('photos', p.id); toast('一張暫存收據無法辨識：' + e.message, 4000); }
        else break;
      }
    }
  } finally { processing = false; await reload(); renderPage(); }
}
async function saveDraft(r, name) {
  const id = newId() + '-d';
  await DB.put('drafts', { id, result: r, created: Date.now(), name: name || '' });
  await reload(); renderPage();
  return id;
}
async function dropDraft(id) { if (!id) return; await DB.del('drafts', id); await reload(); renderPage(); }
function draftLater(also) { closeSheet('detail'); closeSheet('entry'); if (also) closeSheet(also); renderPage(); toast('已暫存到「待確認」，之後在首頁上方點開處理', 3000); }
function openDraft(d) { if (!d) return; if (d.result && d.result.docType === 'list' && /card|bank/.test(d.result.listType)) { openReconcile(JSON.parse(JSON.stringify(d.result.transactions || [])), Object.assign({}, d.result, { draftId: d.id })); } else if (d.result && d.result.docType === 'list') openBatch(d.result, d.id); else openEntry({ receipt: d.result, draftId: d.id }); }

// ---------- 店家查詢 ----------
function openStoreSearch() {
  $('#s-q').value = $('#e-store').value.trim();
  $('#s-near').checked = S.prefs.near !== false;
  renderStoreLocal();
  openSheet('store');
  setTimeout(() => $('#s-q').focus(), 350);
}
function storeItem(s, i, src) {
  return `<button class="store-item" data-src="${src}" data-i="${i}"><div class="ico">${src === 'new' ? icon('pencil') : src === 'local' ? icon('star') : icon('pin')}</div>
    <div><b>${esc(s.name)}</b>${s.address ? `<small>${esc(s.address)}</small>` : ''}${s.phone ? `<small>${icon('phone', 'ii')} ${esc(s.phone)}</small>` : ''}${src === 'local' && s.count ? `<small>記過 ${s.count} 次${s.category ? '・' + esc(s.category) : ''}</small>` : ''}${s.source ? `<small class="faint">${esc(s.source)}</small>` : ''}</div></button>`;
}
let storeOnline = [];
function renderStoreLocal(onlineHtml) {
  const q = $('#s-q').value.trim().toLowerCase();
  const all = (S.meta.stores || []).slice().sort((a, b) => (b.count || 0) - (a.count || 0));
  const local = (q ? all.filter(s => (s.name + ' ' + s.address).toLowerCase().includes(q)) : all).slice(0, 8);
  let h = '';
  if (q) h += `<div class="form-group">${storeItem({ name: $('#s-q').value.trim(), address: '直接使用這個名稱' }, 0, 'new')}</div>`;
  if (local.length) h += `<div class="set-h">常用店家・離線可用</div><div class="form-group">${local.map((s, i) => storeItem(s, i, 'local')).join('')}</div>`;
  if (onlineHtml !== undefined) h += onlineHtml;
  else if (q) h += navigator.onLine && canOnline()
    ? `<button class="btn sec" id="s-go" style="margin-top:4px">${icon('search')}線上搜尋「${esc($('#s-q').value.trim())}」的地址與電話</button>`
    : `<div class="hint" style="margin-top:4px">離線中，只能使用常用店家。連線後可查詢地址與電話。</div>`;
  $('#s-results').innerHTML = h;
  if ($('#s-go')) $('#s-go').onclick = searchOnline;
  $$('#s-results .store-item').forEach(b => b.onclick = () => {
    const i = Number(b.dataset.i), src = b.dataset.src;
    const s = src === 'new' ? { name: $('#s-q').value.trim() } : src === 'local' ? local[i] : storeOnline[i];
    pickStore(s);
  });
  S._local = local;
}
function pickStore(s) {
  $('#e-store').value = s.name || '';
  if (s.address != null && s.address !== '直接使用這個名稱') $('#e-addr').value = s.address || '';
  if (s.phone != null) $('#e-phone').value = s.phone || '';
  E.placeId = s.placeId || '';
  s = { ...s, category: management.category(s.name) || s.category };
  if (s.category && E.type === '支出' && cats('支出').some(c => c.name === s.category)) { E.category = s.category; renderCats(); }
  showStoreExtra();
  closeSheet('store');
}
function getPos() {
  return new Promise(res => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res(null), { timeout: 6000, maximumAge: 300000 });
  });
}
async function searchOnline() {
  const q = $('#s-q').value.trim();
  if (!q) return;
  if (!canOnline()) return toast('離線中無法線上搜尋');
  renderStoreLocal(`<div class="empty" style="padding:20px"><div class="spinner"></div>搜尋中…</div>`);
  const pos = $('#s-near').checked ? await getPos() : null;
  try {
    storeOnline = await api('searchStore', Object.assign({ q }, pos || {}), 45000);
    const kerr = storeOnline.length && /地圖 Key|地圖查詢/.test(storeOnline[0].source || '') ? `<div class="hint exp">${esc(storeOnline[0].source.replace(/^AI 搜尋（|）$/g, ''))}。下面是改用 AI 搜尋的結果。</div>` : '';
    renderStoreLocal(storeOnline.length ? kerr + `<div class="set-h">搜尋結果</div><div class="form-group">${storeOnline.map((s, i) => storeItem(s, i, 'online')).join('')}</div>`
      : `<div class="hint">找不到「${esc(q)}」，可直接使用名稱並手動填寫地址電話。</div>`);
  } catch (e) { renderStoreLocal(`<div class="hint exp">搜尋失敗：${esc(e.message)}</div>`); }
}

/** 待確認：別的工具（Gemini、Gmail 自動記帳等）直接寫進試算表的紀錄＋辨識完還沒存的收據 */
function openPending() {
  const ext = S.ext || [];
  if (!ext.length) {
    if (!S.drafts.length) return toast('目前沒有待確認的項目');
    S.multi = { ids: S.drafts.map(d => d.id), errs: [], pending: true }; return openMulti();
  }
  const row = t => `<div class="mr"><input type="checkbox" checked data-xc="${esc(t.id)}">
      <div class="ico" style="background:${hashTint(t.category || '其他')}">${catInfo(t.type, t.category).icon}</div>
      <div class="nm" data-xo="${esc(t.id)}"><b>${esc(t.store || t.category || TL(t.type))}</b><small>${fmtMD(t.date)}・${esc(TL(t.type))}${t.category ? '・' + esc(t.category) : ''}・${esc(t.type === '振替' ? `${t.account} → ${t.toAccount}` : t.account)}${t.source ? `・來自 ${esc(t.source)}` : ''}</small></div>
      <div class="v num ${t.type === '收入' ? 'inc' : ''}">${money(t.original, t.currency)}${(t.items || []).length ? `<small>${t.items.length} 項</small>` : ''}</div>
      <button class="mr-del" data-xdel="${esc(t.id)}" aria-label="刪除">${icon('trash')}</button></div>`;
  let h = `<div class="hint" style="margin:4px 4px 12px">這些是從 App 以外（例如 Gemini、Gmail 自動記帳、直接改試算表）寫進來的紀錄，確認後才會算進餘額和統計。點店名可以先修改再存。</div>
    <div class="form-group">${ext.map(row).join('')}</div>
    <button class="btn" id="xp-ok">${icon('check')}確認勾選的紀錄</button>`;
  if (S.drafts.length) h += `<button class="btn sec" id="xp-drafts" style="margin-top:8px">${icon('camera')}辨識完還沒儲存的收據（${S.drafts.length}）</button>`;
  closeSheet('detail');
  openSheet('detail', `待確認（${ext.length + S.drafts.length}）`, h);
  const upd = () => { const c = $$('#d-body [data-xc]:checked').length; $('#xp-ok').disabled = !c; $('#xp-ok').lastChild.textContent = `確認勾選的 ${c} 筆`; };
  $$('#d-body [data-xc]').forEach(x => x.onchange = upd); upd();
  $('#xp-ok').onclick = async () => {
    const ids = $$('#d-body [data-xc]:checked').map(x => x.dataset.xc);
    await confirmExt(ids); renderPage(); sync();
    toast(`✓ 已確認 ${ids.length} 筆`);
    if ((S.ext || []).length || S.drafts.length) openPending(); else closeSheet('detail');
  };
  if ($('#xp-drafts')) $('#xp-drafts').onclick = () => { closeSheet('detail'); S.multi = { ids: S.drafts.map(d => d.id), errs: [], pending: true }; openMulti(); };
  $$('#d-body [data-xo]').forEach(b => b.onclick = () => { const t = ext.find(x => x.id === b.dataset.xo); if (!t) return; closeSheet('detail'); setTimeout(() => openEntry({ tx: t }), 150); });
  $$('#d-body [data-xdel]').forEach(b => b.onclick = async e => {
    e.stopPropagation();
    if (!await askConfirm('刪除這筆紀錄？試算表裡的這一筆也會刪掉。')) return;
    await localDeleteTx(b.dataset.xdel); renderPage(); sync();
    if ((S.ext || []).length || S.drafts.length) openPending(); else { closeSheet('detail'); toast('待確認都處理完了'); }
  });
}
