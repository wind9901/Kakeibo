// IKURAですか — 功能：汽車、ふるさと納税、出差、CSV、帳戶與分類管理、錯誤說明
// （由 app.js 拆分；檔案依 index.html 的順序載入，彼此共用全域函式）
'use strict';
// ---------- 汽車 ----------
const CAR_SUBS = [['加油', 'fuel'], ['過路費', 'road'], ['停車費', 'parking'], ['保養維修', 'wrench'], ['洗車', 'drop'], ['保險', 'shield'], ['稅金', 'receipt'], ['貸款', 'bank'], ['購車', 'car'], ['其他', 'box']];
const CAR_RE = [['加油', /加油|ガソリン|燃料|給油|油錢|gas|fuel/i], ['過路費', /過路|高速|ETC|道路料金|有料道路|NEXCO/i], ['停車費', /停車|駐車|パーキング|parking/i],
  ['保養維修', /保養|維修|車検|整備|修理|オイル|タイヤ|點檢|点検/], ['洗車', /洗車/], ['保險', /保險|保険/], ['稅金', /稅|税/], ['貸款', /貸款|ローン/], ['購車', /購車|頭期|車款|購入|納車/]];
function carGroupName(text) { const m = CAR_RE.find(([, re]) => re.test(text || '')); return m ? m[0] : ''; }
const carGroup = t => carGroupName(t.sub) || carGroupName(t.note + ' ' + t.store) || (t.sub || '其他');
const carIcon = g => icon((CAR_SUBS.find(x => x[0] === g) || [0, 'car'])[1]);
const isCarTx = t => t.type === '支出' && t.category === '汽車';
/** 車貸、購車預設不計入日常開銷 */
const defaultExcluded = t => isFuru(t) || t.category === '汽車' && /貸款|ローン|購車|頭期|車款|納車/.test((t.sub || '') + ' ' + (t.note || '') + ' ' + (t.store || ''));
const isProxy = t => t.proxy === '1' || t.proxy === true;
const isExcluded = t => t.type !== '振替' && !t.trip && (isProxy(t) || t.excl === '1' || (t.excl !== '0' && defaultExcluded(t)));
const isDaily = t => t.type !== '振替' && !t.trip && !isExcluded(t);
/** 加油紀錄與油耗（滿油法：本次里程 − 上次里程 ÷ 本次加油量） */
function fuelLog() {
  const list = S.txs.filter(t => isCarTx(t) && carGroup(t) === '加油').map(t => ({ t, date: t.date, liters: Number(t.liters) || 0, price: Number(t.unitPrice) || (t.liters ? t.jpy / t.liters : 0), odo: Number(t.odo) || 0 }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.odo - b.odo);
  let prev = null;
  list.forEach(r => {
    r.eff = null;
    if (r.odo > 0) {
      if (prev && r.liters > 0 && r.odo > prev.odo && r.odo - prev.odo < 3000) { r.dist = r.odo - prev.odo; r.eff = Math.round(r.dist / r.liters * 10) / 10; }
      prev = r;
    }
  });
  return list;
}
function renderCar() {
  if (S.heroH) document.documentElement.style.setProperty('--hero-h', S.heroH + 'px');
  const all = S.txs.filter(isCarTx);
  const ym = cycleKey(today()), cr = cycleRange(ym), yr = today().slice(0, 4);
  const sum = arr => arr.reduce((a, t) => a + t.jpy, 0);
  $('#c-lbl').textContent = `${Number(ym.slice(5))}月汽車支出`;
  $('#c-month').textContent = yen(sum(all.filter(t => t.date >= cr.from && t.date <= cr.to)));
  $('#c-year').textContent = yen(sum(all.filter(t => t.date.startsWith(yr))));
  const log = fuelLog();
  const effs = log.filter(r => r.eff);
  const totDist = effs.reduce((a, r) => a + r.dist, 0), totL = effs.reduce((a, r) => a + r.liters, 0);
  $('#c-eff').textContent = totL ? (Math.round(totDist / totL * 10) / 10) + ' km/L' : '—';
  const lastP = log.filter(r => r.price).pop();
  $('#c-price').textContent = lastP ? '¥' + (Math.round(lastP.price * 10) / 10) + '/L' : '—';
  // 圖表
  const C = { exp: cssv('--expense'), inc: cssv('--income') };
  const lbl = arr => arr.map(r => fmtMD(r.date));
  const tk = n => n <= 6 ? [...Array(n).keys()] : [0, Math.round((n - 1) / 3), Math.round((n - 1) * 2 / 3), n - 1];
  if (effs.length >= 2) lineChart($('#ch-eff'), { height: 170, fit: true, labels: lbl(effs), ticks: tk(effs.length), tipLabel: i => effs[i].date + `・${effs[i].dist} km`, fmt: v => v + ' km/L', series: [{ name: '油耗', color: C.inc, values: effs.map(r => r.eff), dots: true, endDot: true }] });
  else $('#ch-eff').innerHTML = `<div class="empty" style="padding:22px 8px">加油時填寫「加油量」與「里程」<br>累積 3 筆以上就會畫出油耗趨勢</div>`;
  $('#c-effHint').textContent = effs.length ? `以滿油法計算：兩次加油的里程差 ÷ 本次加油量。共 ${effs.length} 筆` : '';
  const pr = log.filter(r => r.price > 0);
  if (pr.length >= 2) lineChart($('#ch-price'), { height: 150, fit: true, labels: lbl(pr), ticks: tk(pr.length), tipLabel: i => pr[i].date, fmt: v => '¥' + (Math.round(v * 10) / 10) + '/L', series: [{ name: '油價', color: C.exp, values: pr.map(r => Math.round(r.price * 10) / 10), dots: true, endDot: true }] });
  else $('#ch-price').innerHTML = `<div class="empty" style="padding:22px 8px">加油時填寫每公升油價，就會畫出油價趨勢</div>`;
  // 分類
  const range = S.carRange || 'year';
  $$('#c-range button').forEach(b => b.classList.toggle('on', b.dataset.r === range));
  const scope = range === 'year' ? all.filter(t => t.date.startsWith(yr)) : all;
  const g = {}; scope.forEach(t => { const k = carGroup(t); g[k] = (g[k] || 0) + t.jpy; });
  const rows = Object.entries(g).sort((a, b) => b[1] - a[1]); const mx = Math.max(1, ...rows.map(x => x[1])); const tot = sum(scope);
  $('#c-cats').innerHTML = rows.length ? rows.map(([k, v]) => `<div class="cbar"><div class="ico" style="background:${hashTint(k)}">${carIcon(k)}</div><div><div class="nm"><span>${esc(k)}</span><small>${Math.round(v / tot * 100)}%</small></div><div class="track"><div class="fill" style="width:${v / mx * 100}%"></div></div></div><div class="v num">${yen(v)}</div></div>`).join('') +
    `<div class="stat-row" style="margin-top:6px"><span>合計</span><b class="num">${yen(tot)}</b></div>` : '<div class="empty" style="padding:12px">還沒有汽車相關紀錄</div>';
  // 加油紀錄
  const recent = log.slice().reverse().slice(0, 12);
  $('#c-fuel').innerHTML = recent.length ? recent.map(r => `<button class="fuel-row" data-id="${esc(r.t.id)}"><div class="d">${fmtMD(r.date)}</div>
      <div><b class="num">${r.liters ? r.liters + ' L' : '—'}</b> <span class="faint">${r.price ? '@ ¥' + (Math.round(r.price * 10) / 10) : ''}</span><div class="d">${r.odo ? r.odo.toLocaleString() + ' km' : '未填里程'}・${yen(r.t.jpy)}</div></div>
      <div class="eff num">${r.eff ? r.eff : '—'}<small>${r.eff ? 'km/L' : r.odo ? '首筆' : ''}</small></div></button>`).join('')
    : '<div class="empty" style="padding:16px">還沒有加油紀錄</div>';
  $$('#c-fuel [data-id]').forEach(b => b.onclick = () => openDetail(b.dataset.id));
  const lst = all.slice(0, 30);
  $('#c-list').innerHTML = lst.length ? `<div class="tx-group">${lst.map(txRow).join('')}</div>` : `<div class="card empty"><span class="em">${icon('car')}</span>記一筆汽車花費，或拍加油收據</div>`;
  bindTx($('#c-list'));
}

// ---------- 出差（另計）----------
// ---------- ふるさと納税 ----------
const FURU_CAT = 'ふるさと納税';
const isFuru = t => t.type === '支出' && (t.category === FURU_CAT || /ふるさと納税|ふるさとチョイス|さとふる|ふるなび|楽天ふるさと/.test((t.sub || '') + ' ' + (t.store || '') + ' ' + (t.note || '')));
const furuP = () => { const f = S.prefs.furusato || {}; return { limits: f.limits || {}, mode: f.mode || {}, st: f.st || {} }; };
async function furuSave(f) {
  // 只留近 4 年的寄附狀態，避免越存越大
  const keep = new Set(S.txs.filter(t => isFuru(t) && t.date >= (new Date().getFullYear() - 3) + '-01-01').map(t => t.id));
  Object.keys(f.st).forEach(id => { if (!keep.has(id)) delete f.st[id]; });
  S.prefs.furusato = f; await persist('prefs');
  await DB.put('ops', { op: 'settings', settings: { furusato: f } }); renderSync(); sync();
}
async function ensureFuruCat() {
  if (!cats('支出').some(c => c.name === FURU_CAT)) await addCategory('支出', FURU_CAT, 'heart');
}
/** 大數字太長時自動縮小，不會超出畫面 */
function fitBig(el) {
  if (!el) return;
  el.style.fontSize = '';
  requestAnimationFrame(() => {
    let fs = parseFloat(getComputedStyle(el).fontSize) || 40;
    const min = Math.max(24, fs * .38);
    while (el.scrollWidth > el.clientWidth + 1 && fs > min) { fs -= 2; el.style.fontSize = fs + 'px'; }
  });
}
window.addEventListener('resize', () => $$('.hero .big, .fu-head .big').forEach(fitBig));
function renderFuru() {
  const box = $('#a-furu');
  const y = S.furuYear || (S.furuYear = new Date().getFullYear());
  const f = furuP(), lim = Number(f.limits[y]) || 0;
  const list = S.txs.filter(t => isFuru(t) && (t.date || '').slice(0, 4) === String(y)).sort((a, b) => b.date.localeCompare(a.date));
  const sum = list.reduce((a, t) => a + (t.jpy || 0), 0);
  const towns = [...new Set(list.map(t => (t.store || '').trim() || '（未填自治體）'))];
  const st = id => f.st[id] || {};
  const nOs = list.filter(t => st(t.id).os).length, nGift = list.filter(t => st(t.id).gift).length;
  const auto = towns.length > 5 ? 'tax' : 'os';
  const mode = f.mode[y] || auto;
  const pct = lim ? Math.min(100, sum / lim * 100) : 0;
  const now = new Date(), thisY = now.getFullYear();
  const warns = [];
  if (mode === 'os' && towns.length > 5) warns.push(`今年寄附了 ${towns.length} 個自治體，超過ワンストップ特例的 5 個上限，要改用確定申告。`);
  if (mode === 'os' && nOs < list.length && y >= thisY - 1) warns.push(`還有 ${list.length - nOs} 筆ワンストップ申請書沒寄出（期限 ${y + 1}/1/10 必着）。`);
  if (mode === 'tax' && list.length && y === thisY - 1 && now.getMonth() < 3) warns.push(`記得在 ${y + 1}/3/15 前做確定申告，寄附金受領証明書要留著。`);
  if (lim && sum > lim) warns.push(`已經超過上限 ${money(sum - lim)}，超過的部分不會扣稅，等於自己多付。`);
  else if (lim && y === thisY && sum < lim) warns.push(`<i>info</i>今年還可以再捐 ${money(lim - sum)}，${y}/12/31 前付款才算今年。`);
  const row = t => { const s0 = st(t.id); const gift = t.items && t.items[0] ? (t.items[0].name_zh || t.items[0].name) : (t.sub && !/ふるさと/.test(t.sub) ? t.sub : t.note || '');
    return `<div class="fu-row"><button class="nm" data-fo="${t.id}"><b>${esc(t.store || '（未填自治體）')}</b><small>${fmtMD(t.date)}${gift ? '・' + esc(gift) : ''}</small></button><span class="amt num">${money(t.jpy)}</span>
      <div class="st">${mode === 'os' ? `<button class="fu-chip ${s0.os ? 'on' : ''}" data-fs="os" data-id="${t.id}">${icon(s0.os ? 'check' : 'doc')}${s0.os ? '申請書已寄出' : '申請書未寄'}</button>` : ''}
      <button class="fu-chip ${s0.gift ? 'on' : ''}" data-fs="gift" data-id="${t.id}">${icon(s0.gift ? 'check' : 'gift')}${s0.gift ? '返禮品已到' : '返禮品未到'}</button>
      <button class="fu-chip ${s0.cert ? 'on' : ''}" data-fs="cert" data-id="${t.id}">${icon(s0.cert ? 'check' : 'receipt')}${s0.cert ? '有受領證明' : '受領證明未到'}</button></div></div>`; };
  box.innerHTML = `<div class="fu-year"><button data-fy="-1" aria-label="前一年">${icon('chevL')}</button><b>${y} 年</b><button data-fy="1" aria-label="下一年">${icon('chevR')}</button></div>
    <div class="fu-head"><div class="lbl"><span>已寄附</span><button class="link" id="fu-lim">${lim ? '上限 ' + money(lim) + '・修改' : '設定上限額'}</button></div>
      <div class="big num">${money(sum)}${lim ? `<small>/ ${money(lim)}</small>` : ''}</div>
      ${lim ? `<div class="fu-bar ${sum > lim ? 'over' : ''}"><i style="width:${pct}%"></i></div>
      <div class="fu-sub"><span>${sum > lim ? '超過 ' + money(sum - lim) : '剩餘 ' + money(lim - sum)}</span><span>實際負擔約 ${money(list.length ? 2000 + Math.max(0, sum - lim) : 0)}</span></div>` : `<div class="fu-sub"><span>先設定上限額，才知道還能捐多少</span></div>`}</div>
    <div class="fu-stats"><div><b>${towns.length}</b>自治體${mode === 'os' ? '（上限 5）' : ''}</div><div><b>${mode === 'os' ? nOs + '/' + list.length : '—'}</b>申請書已寄</div><div><b>${nGift}/${list.length}</b>返禮品已到</div></div>
    <div class="seg fu-mode" id="fu-mode"><button data-m="os" class="${mode === 'os' ? 'on' : ''}">ワンストップ特例</button><button data-m="tax" class="${mode === 'tax' ? 'on' : ''}">確定申告</button></div>
    ${warns.map(w => /^<i>info<\/i>/.test(w) ? `<div class="fu-warn info">${w.slice(11)}</div>` : `<div class="fu-warn">${w}</div>`).join('')}
    ${list.length ? list.map(row).join('') : `<div class="fu-empty">${y} 年還沒有ふるさと納税的紀錄</div>`}
    <button class="btn" id="fu-add" style="margin-top:16px">${icon('plus')}新增寄附</button>
    <div class="hint" style="margin-top:10px">分類選「${FURU_CAT}」、店家填自治體名稱（例如 北海道紋別市），品項或備註寫返禮品。ふるさと納税不算進日常開銷。</div>`;
  fitBig($('#a-furu .fu-head .big'));
  $$('#a-furu [data-fy]').forEach(b => b.onclick = () => { S.furuYear = y + Number(b.dataset.fy); renderFuru(); });
  $$('#a-furu [data-fo]').forEach(b => b.onclick = () => openDetail(b.dataset.fo));
  $$('#a-furu [data-fs]').forEach(b => b.onclick = async () => {
    const g = furuP(), id = b.dataset.id, k = b.dataset.fs;
    g.st[id] = Object.assign({}, g.st[id]); g.st[id][k] = g.st[id][k] ? 0 : 1;
    await furuSave(g); renderFuru();
  });
  $$('#fu-mode button').forEach(b => b.onclick = async () => { const g = furuP(); g.mode[y] = b.dataset.m; await furuSave(g); renderFuru(); });
  $('#fu-lim').onclick = async () => {
    const v = await askText(`${y} 年的ふるさと納税上限額（日圓）\n可以用總務省或各網站的試算結果，不知道就先填大概。`, lim || '');
    if (v === null) return;
    const n = Math.round(Number(String(v).replace(/[^\d.]/g, '')) || 0);
    const g = furuP(); if (n) g.limits[y] = n; else delete g.limits[y];
    await furuSave(g); renderFuru();
  };
  $('#fu-add').onclick = async () => { await ensureFuruCat(); openEntry({ category: FURU_CAT, date: y === thisY ? today() : y + '-12-31' }); };
}
function renderTrips() {
  const all = S.txs.filter(t => t.trip && t.type !== '振替');
  const by = {}, un = [];
  all.forEach(t => { const r = tripOf(t); if (r) (by[r.id] = by[r.id] || []).push(t); else un.push(t); });
  const sumOf = g => { const e = g.filter(t => t.type === '支出').reduce((a, t) => a + t.jpy, 0), r = g.filter(t => t.type === '收入').reduce((a, t) => a + t.jpy, 0); return { e, r }; };
  const catsOf = g => { const m = {}; g.filter(t => t.type === '支出').forEach(t => m[t.category] = (m[t.category] || 0) + t.jpy); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const txList = g => { const days = {}; g.slice().sort((a, b) => b.date.localeCompare(a.date)).forEach(t => (days[t.date] = days[t.date] || []).push(t));
    return Object.keys(days).sort().reverse().map(d => `<div class="tx-group"><div class="tx-day"><span>${fmtMD(d)}（${'日一二三四五六'[new Date(d + 'T12:00:00').getDay()]}）</span></div>${days[d].map(txRow).join('')}</div>`).join(''); };
  const card = (r, g) => {
    const { e, r: rb } = sumOf(g), cats = catsOf(g), net = e - rb;
    return `<div class="card trip-card" data-trip="${esc(r.id)}">
      <div class="tc-h"><div class="ico" style="background:${hashTint(r.name)}">${icon('plane')}</div><div class="mid"><b>${esc(r.name)}</b><small>${tripRange(r)}・${tripDays(r)} 天${g.length ? `・${g.length} 筆` : ''}${r.note ? '・' + esc(r.note) : ''}</small></div>${r.closed ? '<span class="pill" style="font-size:12px;padding:2px 8px">已結案</span>' : ''}<button class="icon-btn sm" data-tclose="${esc(r.id)}" aria-label="${r.closed ? '重新開啟' : '結案'}" title="${r.closed ? '重新開啟' : '結案（隱藏）'}">${icon(r.closed ? 'undo' : 'archive')}</button><button class="icon-btn sm" data-tedit="${esc(r.id)}" aria-label="編輯">${icon('pencil')}</button></div>
      <div class="tc-n"><div><small>支出</small><b class="num exp">${yen(e)}</b></div><div><small>報銷</small><b class="num inc">${yen(rb)}</b></div><div><small>${net >= 0 ? '自付／待報銷' : '報銷多出'}</small><b class="num">${yen(Math.abs(net))}</b></div></div>
      ${cats.length ? `<div class="tc-cats">${cats.map(([k, v]) => `<span>${esc(k)} ${yen(v)}</span>`).join('')}</div>` : ''}
      ${g.length ? `<details><summary>查看 ${g.length} 筆明細 ›</summary>${txList(g)}</details>` : `<div class="hint" style="margin:10px 0 0">這幾天還沒有標為出差的紀錄。記帳時打開「出差」開關，日期落在 ${tripRange(r)} 就會自動算進來。</div>`}
    </div>`;
  };
  const trips = tripsAll();
  const yr = S.prefs.tripYear || 'all';
  const years = [...new Set(trips.map(t => String(t.start).slice(0, 4)).filter(Boolean))].sort().reverse();
  const inYr = trips.filter(t => yr === 'all' || String(t.start).startsWith(yr));
  const closedN = inYr.filter(t => t.closed).length;
  const shown = inYr.filter(t => !t.closed || S.showClosedTrips);
  const totE = shown.reduce((a, r) => a + sumOf(by[r.id] || []).e, 0), totR = shown.reduce((a, r) => a + sumOf(by[r.id] || []).r, 0);
  $('#a-trips').innerHTML = `
    <div class="trip-top"><div class="grow">${shown.length ? `${yr === 'all' ? '全部' : yr + ' 年'} ${shown.length} 趟・支出 ${yen(totE)}${totR ? '・報銷 ' + yen(totR) : ''}` : '每一趟出差分開記'}</div>
      ${years.length > 1 ? `<select class="chip-sel" id="tp-year"><option value="all">全部年份</option>${years.map(y => `<option ${y === yr ? 'selected' : ''}>${y}</option>`).join('')}</select>` : ''}
      <button class="btn sm" id="tp-add">${icon('plus')} 新增出差</button></div>
    ${un.length ? `<div class="card trip-card unassigned"><div class="tc-h"><div class="ico" style="background:var(--muted)">${icon('luggage')}</div><div class="mid"><b>未分配到出差</b><small>${un.length} 筆・支出 ${yen(sumOf(un).e)}${sumOf(un).r ? '・報銷 ' + yen(sumOf(un).r) : ''}</small></div></div>
      <div class="hint" style="margin:8px 0 0">這些紀錄有標出差，但日期不在任何一趟出差裡。可以依日期自動分成幾趟（相隔超過 2 天就分開），之後再改名字。</div>
      <div style="display:flex;gap:8px;margin-top:10px"><button class="btn sm" id="tp-auto">${icon('sparkles')} 依日期自動分組</button></div>
      <details><summary>查看 ${un.length} 筆 ›</summary>${txList(un)}</details></div>` : ''}
    ${shown.map(r => card(r, by[r.id] || [])).join('') || (un.length ? '' : `<div class="card empty"><span class="em">${icon('luggage')}</span>還沒有出差紀錄<br><small>按「新增出差」建立一趟，例如「四日市 11/11–11/13」</small></div>`)}
    ${closedN ? `<button class="link trip-closed-toggle" id="tp-closedT">${S.showClosedTrips ? '隱藏已結案的出差' : `顯示已結案的 ${closedN} 趟`}</button>` : ''}
    <div class="hint" style="margin:4px 8px 14px">報銷處理完可以按 ${icon('archive')} 結案，結案的出差會隱藏。記帳時打開「出差」開關：預設依日期自動歸到那一趟，也可以直接選哪一趟。出差的支出與報銷不算進日常開銷、圖表與省錢建議。</div>`;
  bindTx($('#a-trips'));
  $('#tp-add').onclick = () => openTripEdit();
  if ($('#tp-year')) $('#tp-year').onchange = e => { S.prefs.tripYear = e.target.value; persist('prefs'); renderTrips(); };
  $$('[data-tedit]', $('#a-trips')).forEach(b => b.onclick = () => openTripEdit(b.dataset.tedit));
  $$('[data-tclose]', $('#a-trips')).forEach(b => b.onclick = async () => {
    const r = (S.meta.trips || []).find(x => x.id === b.dataset.tclose); if (!r) return;
    await saveTrip(Object.assign({}, r, { closed: r.closed ? '' : '1' }));
    toast(r.closed ? `已重新開啟「${r.name}」` : `「${r.name}」已結案並隱藏`); renderTrips(); renderSync(); sync();
  });
  if ($('#tp-closedT')) $('#tp-closedT').onclick = () => { S.showClosedTrips = !S.showClosedTrips; renderTrips(); };
  if ($('#tp-auto')) $('#tp-auto').onclick = () => autoGroupTrips(un);
}
/** 未分配的出差紀錄依日期分群（間隔超過 2 天就分開），每群建一趟 */
async function autoGroupTrips(un) {
  const ds = [...new Set(un.map(t => t.date))].sort(); if (!ds.length) return;
  const gs = []; let cur = [ds[0]];
  for (let i = 1; i < ds.length; i++) {
    const gap = (new Date(ds[i] + 'T12:00:00') - new Date(cur[cur.length - 1] + 'T12:00:00')) / 864e5;
    if (gap > 2) { gs.push(cur); cur = [ds[i]]; } else cur.push(ds[i]);
  }
  gs.push(cur);
  if (!await askConfirm(`要建立 ${gs.length} 趟出差嗎？\n\n${gs.map(g => fmtMD(g[0]) + (g.length > 1 ? '–' + fmtMD(g[g.length - 1]) : '')).join('\n')}\n\n名稱先叫「出差」，之後可以按鉛筆改成地點。`)) return;
  for (const g of gs) await saveTrip({ id: newId(), name: '出差', start: g[0], end: g[g.length - 1], note: '' });
  toast(`已建立 ${gs.length} 趟出差`); renderTrips(); renderSync(); sync();
}
function openTripEdit(id) {
  const r = id ? (S.meta.trips || []).find(x => x.id === id) : null;
  const n = r ? S.txs.filter(t => t.trip && tripOf(t) === r).length : 0;
  openSheet('trip', r ? '編輯出差' : '新增出差', `
    <div class="form-group">
      <div class="frow"><label>名稱</label><input id="tp-name" placeholder="例：四日市" value="${esc(r ? r.name : '')}"></div>
      <div class="frow"><label>開始</label><input type="date" id="tp-from" value="${r ? r.start : today()}"></div>
      <div class="frow"><label>結束</label><input type="date" id="tp-to" value="${r ? r.end || r.start : today()}"></div>
      <div class="frow"><label>備註</label><input id="tp-note" placeholder="客戶、目的…（選填）" value="${esc(r ? r.note : '')}"></div>
      <div class="frow"><div class="grow">已結案<small>報銷處理完，從出差列表隱藏</small></div><label class="switch"><input type="checkbox" id="tp-closed" ${r && r.closed ? 'checked' : ''}><span></span></label></div>
    </div>
    <div class="hint">日期範圍內標為「出差」的紀錄會自動算進這一趟。</div>
    <div style="display:flex;gap:10px;margin-top:14px">${r ? `<button class="btn danger" id="tp-del">刪除</button>` : ''}<button class="btn" style="flex:1" id="tp-save">儲存</button></div>`);
  setTimeout(() => { if (!r) $('#tp-name').focus(); }, 250);
  $('#tp-save').onclick = async () => {
    const name = $('#tp-name').value.trim(); let a = $('#tp-from').value, b = $('#tp-to').value || a;
    if (!name) { toast('請填名稱'); $('#tp-name').focus(); return; }
    if (!a) { toast('請選開始日'); return; }
    if (b < a) [a, b] = [b, a];
    await saveTrip({ id: r ? r.id : newId(), name, start: a, end: b, note: $('#tp-note').value.trim(), closed: $('#tp-closed').checked ? '1' : '' });
    closeSheet('trip'); toast(r ? '已更新' : `已新增「${name}」`); renderPage(); renderSync(); sync();
  };
  if (r) $('#tp-del').onclick = async () => {
    if (!await askConfirm(`刪除「${r.name}」？${n ? `\n裡面的 ${n} 筆紀錄仍保留出差標記，會變成依日期自動對應。` : ''}`)) return;
    await deleteTripLocal(r.id); closeSheet('trip'); toast('已刪除'); renderPage(); renderSync(); sync();
  };
}

// ---------- CSV 讀取工具 ----------
function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.length > 1 || r[0]);
}
async function readTextAuto(file) {
  const buf = await file.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\uFEFF/, ''); }
  catch (e) { return new TextDecoder('shift_jis').decode(buf); }
}
const nk = s => String(s || '').normalize('NFKC').trim();

// ---------- 帳戶 / 標籤 / 分類（手動新增）----------
function typeOptions(sel) {
  return accountTypes().map(t => `<option ${t === sel ? 'selected' : ''}>${esc(t)}</option>`).join('') + '<option value="__new">＋ 新增標籤…</option>';
}
async function addTag() {
  const name = (await askText('新增帳戶標籤名稱（例：證券、儲值卡）') || '').trim().slice(0, 20);
  if (!name) return null;
  if (!accountTypes().includes(name)) {
    S.meta.accountTypes = (S.meta.accountTypes || []).concat(name); await persist('meta');
    await DB.put('ops', { op: 'accountType', name }); await reload(); sync();
  }
  toast('✓ 已新增標籤「' + name + '」');
  return name;
}
function openAccountEditor(tag) { openSettings({ newAcc: tag || '' }); }
function changeAccType(name) { openSettings({ edit: name }); }
function renderCatMgr() {
  const ty = S.catMgrType || '支出';
  $$('#catMgrSeg button').forEach(b => b.classList.toggle('on', b.dataset.ct === ty));
  $('#catMgr').innerHTML = `<div class="cat-mgr">${cats(ty).map(c => `<span class="cm">${catInfo(ty, c.name).icon} ${esc(c.name)}<button data-cdel="${esc(c.name)}" title="刪除">${icon('x')}</button></span>`).join('')}</div>`;
  $$('[data-cdel]').forEach(b => b.onclick = () => deleteCategory(ty, b.dataset.cdel));
}
async function addCategory(type, name, icon0) {
  name = String(name || '').trim().slice(0, 20);
  if (!name) { toast('請輸入分類名稱'); return null; }
  const list = S.meta.categories[type] = (S.meta.categories[type] || DEFAULT_CATS[type]).slice();
  if (list.some(c => c.name === name)) { toast('分類已存在'); return name; }
  const c = { name, icon: glyphName(icon0, 'tag') };
  list.push(c); await persist('meta');
  await DB.put('ops', { op: 'category', category: Object.assign({ type }, c) }); await reload(); sync();
  toast(`✓ 已新增分類 ${name}`);
  return name;
}
async function deleteCategory(type, name) {
  if (cats(type).length <= 1) return toast('至少要保留一個分類');
  const n = S.txs.filter(t => t.type === type && t.category === name).length;
  if (!await askConfirm(`刪除分類「${name}」？${n ? `\n已記錄的 ${n} 筆會保留原本的分類名稱。` : ''}`)) return;
  S.meta.categories[type] = cats(type).filter(c => c.name !== name); await persist('meta');
  await DB.put('ops', { op: 'categoryDel', category: { type, name } }); await reload(); sync();
  renderCatMgr();
}
function openCategoryEditor(type) {
  openSheet('detail', `新增${TL(type)}分類`, `<div class="form-group" style="margin-top:12px">
    <div class="frow"><label>名稱</label><input id="qc-name" placeholder="分類名稱"></div></div>
    <div class="set-h">圖示</div><div class="form-group" style="padding:10px">${iconPicker('qc-icon')}</div>
    <button class="btn" id="qc-ok">${icon('check')}新增並使用</button>`);
  bindPicker($('#sh-detail'));
  setTimeout(() => $('#qc-name').focus(), 300);
  $('#qc-ok').onclick = async () => {
    const n = await addCategory(type, $('#qc-name').value, $('#qc-icon').dataset.v);
    if (!n) return;
    closeSheet('detail');
    if (E.type === type) { E.category = n; renderCats(); itemSum(); fillSubList(); onCatChange(); }
  };
}
async function setMonthStart(v) {
  S.prefs.monthStart = Math.min(28, Math.max(1, Number(v) || 1)); await persist('prefs');
  await DB.put('ops', { op: 'settings', settings: { monthStart: S.prefs.monthStart } }); await reload();
  S.listMonth = S.anaMonth = cycleKey(today()); S.rRef = today();
  const r = cycleRange(S.listMonth); renderMsPreview();
  toast(`✓ 每月從 ${S.prefs.monthStart} 日開始・本期 ${fmtMD(r.from)}～${fmtMD(r.to)}`);
  renderPage(); sync();
}

async function setMonthShift(on) {
  S.prefs.monthShift = !!on; await persist('prefs');
  await DB.put('ops', { op: 'settings', settings: { monthShift: S.prefs.monthShift } });
  S.listMonth = S.anaMonth = cycleKey(today()); S.rRef = today();
  const r = cycleRange(S.listMonth); renderMsPreview();
  toast(`✓ ${on ? '遇假日提前' : '固定日期'}・本期 ${fmtMD(r.from)}～${fmtMD(r.to)}`);
  renderPage(); sync();
}
function renderMsPreview() {
  const el = $('#ms-preview'); if (!el) return;
  if (monthStartDay() === 1) { el.textContent = '每月 1 日開始時不會提前。'; return; }
  const k = cycleKey(today());
  el.innerHTML = '接下來的區間：' + [0, 1, 2].map(i => { const ym = addMonths(k, i), r = cycleRange(ym); return `${Number(ym.slice(5))}月 ${fmtMD(r.from)}～${fmtMD(r.to)}`; }).join('<br>');
}
async function calibrate(name) {
  const a = balances().list.find(x => x.name === name);
  if (!a) return;
  const v = await askText(`「${name}」現在實際的餘額是多少？${a.type === '信用卡' ? '\n（信用卡請輸入未繳金額的負數，例如 -35000）' : ''}`, String(Math.round(a.balance)));
  if (v == null) return;
  const actual = parseAmt(v);
  if (isNaN(actual)) return toast('金額格式錯誤');
  const acc = S.meta.accounts.find(x => x.name === name);
  acc.initial = Math.round(((Number(acc.initial) || 0) + actual - a.balance) * 100) / 100;
  await persist('meta');
  await DB.put('ops', { op: 'accountUpdate', account: { name, initial: acc.initial } }); await reload();
  toast(`✓ ${name} 已校正為 ${money(actual, acc.currency)}`); renderPage(); renderSync(); sync(); if ($('#sh-set').classList.contains('on')) renderAccMgr();
}

// ---------- 錯誤說明 & AI 診斷 ----------
function showAIError(msg) {
  const old = /未知的動作/.test(msg);
  const tips = old ? ['Apps Script 的程式還是舊版：「部署」→「管理部署作業」→ 編輯 →「版本：新版本」→「部署」。']
    : /Key 無效|API key/i.test(msg) ? ['到 Google AI Studio 重新複製金鑰，貼到「設定 → API Key」後儲存。']
    : /額度|quota|429/i.test(msg) ? ['免費額度每天有限（太平洋時間午夜，約日本下午 4～5 點重置）。', '常用的話，在 Google AI Studio 的 Billing 開啟付費就不會被限制。', '現在可以先改用手動輸入。']
    : /模型/.test(msg) ? ['把「設定 → 模型」清空後儲存，系統會自動找可用的模型。']
    : /逾時|無法連線/.test(msg) ? ['網路不穩或 AI 回應較慢，請再試一次。']
    : ['按下方「執行診斷」找出問題。'];
  openSheet('detail', '辨識失敗', `<div class="card"><div style="font-weight:700;margin-bottom:8px">${icon('alert', 'ii')} ${esc(msg)}</div>
    <div class="advice">${tips.map(t => `<div>・${esc(t)}</div>`).join('')}</div></div>
    <div class="btn-row"><button class="btn sec" data-e="manual">${icon('pencil')}改用手動輸入</button><button class="btn" data-e="diag">${icon('search')}執行診斷</button></div>
    <div class="hint" style="margin-top:12px">詳細錯誤會記在試算表的「錯誤紀錄」工作表。</div>`);
  $('[data-e=manual]').onclick = () => { closeSheet('detail'); if (!$('#sh-entry').classList.contains('on')) openEntry(); };
  $('[data-e=diag]').onclick = () => runDiag();
}
async function runDiag() {
  if (!canOnline()) return toast(navigator.onLine ? '請先在設定連線 Google 試算表' : '需要網路才能診斷');
  closeSheet('set');
  busy(true, '診斷中…', '檢查金鑰、可用模型並實際呼叫一次');
  let r;
  try { r = await api('testAI', {}, 120000); }
  catch (e) {
    busy(false);
    const old = /未知的動作/.test(e.message);
    return openSheet('detail', 'AI 診斷', `<div class="card"><div style="font-weight:700">${icon('xCircle', 'ii bad')} ${esc(old ? '後端是舊版程式' : e.message)}</div>
      <div class="advice" style="margin-top:6px">${old ? '請到 Apps Script 貼上新版 Code.gs，然後「部署」→「管理部署作業」→ 編輯 →「版本：新版本」→「部署」。' : '請確認設定裡的 API 網址與連線碼。'}</div></div>`);
  }
  busy(false);
  openSheet('detail', 'AI 診斷', `<div class="card" style="padding:4px 0">${r.steps.map(x => `<div class="kv"><span>${x.ok ? icon('okCircle', 'ii good') : icon('xCircle', 'ii bad')} ${esc(x.name)}</span><span style="font-weight:500">${esc(x.msg)}</span></div>`).join('')}</div>
    <div class="card"><b>${r.ok ? 'AI 連線正常，可以拍收據了' : '請依照標示紅色的說明修正後再試一次'}</b></div>`);
}
