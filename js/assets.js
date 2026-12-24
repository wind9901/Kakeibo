// IKURAですか — 股票資產、台灣貸款、版本更新紀錄
// （由 app.js 拆分；檔案依 index.html 的順序載入，彼此共用全域函式）
'use strict';
// ---------- 股票資產（RSU、ESPP、台股）----------
const INV_CURS = ['JPY', 'TWD', 'USD'];
const LOT_T = { '持股': ['目前持股', 'wallet'], '買入': ['買入', 'plus'], '賣出': ['賣出', 'transfer'], 'RSU歸屬': ['RSU 歸屬', 'gift'], 'ESPP購買': ['ESPP 購買', 'briefcase'] };
const invCurOf = sym => /^\d{4,6}[A-Z]?$/.test(sym) || /^TPE[:：]/i.test(sym) ? 'TWD' : /^TYO[:：]/i.test(sym) ? 'JPY' : 'USD';
const normSym = s => nk(s).toUpperCase().replace(/^TPE[:：]/, '').replace(/\s+/g, '');
const fxOf = c => (S.inv.fx || {})[c] || (c === 'JPY' ? 1 : 0);
const invConv = (v, from, to) => { const a = fxOf(from), b = fxOf(to); return a && b ? v * a / b : 0; };
/** 依券商＋代號整理持股：股數、成本（取得日市價）、市值、損益；RSU 未到歸屬日的列為未歸屬 */
function invCalc() {
  const t = today(), lots = (S.inv.lots || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const G = {}, unvested = [];
  lots.forEach(l => {
    if (l.type === 'RSU歸屬' && l.date > t) { unvested.push(l); return; }
    if (l.date > t) return;
    const k = (l.broker || '') + '|' + l.symbol;
    const g = G[k] = G[k] || { key: k, broker: l.broker || '未指定', symbol: l.symbol, name: '', currency: l.currency || invCurOf(l.symbol), shares: 0, cost: 0, realized: 0, lots: [] };
    if (l.name && !g.name) g.name = l.name;
    g.lots.push(l);
    if (l.type === '賣出') { const avg = g.shares ? g.cost / g.shares : 0; g.realized += l.shares * (l.price - avg) - (l.fee || 0) - (l.tax || 0); g.cost -= avg * l.shares; g.shares -= l.shares; }
    else if (l.type === 'RSU歸屬') { const n = l.shares - (l.withheld || 0); g.shares += n; g.cost += n * (l.fmv || 0); }
    else if (l.type === 'ESPP購買') { g.shares += l.shares; g.cost += l.shares * (l.fmv || l.price); }
    else { g.shares += l.shares; g.cost += l.shares * l.price; if (l.type === '持股' && !l.price) g.noCost = true; }
  });
  const list = Object.values(G).map(g => {
    const p = (S.inv.prices || {})[g.symbol] || {};
    const cjk = x => /[\u3400-\u9fff]/.test(x || '');
    g.name = (cjk(p.name) && !cjk(g.name) ? p.name : g.name) || p.name || ''; g.price = p.price || 0; g.prev = p.prev || 0; g.manual = !p.auto && !!p.manual;
    g.value = g.shares * g.price; g.pl = g.noCost ? 0 : g.value - g.cost; g.day = g.prev ? g.shares * (g.price - g.prev) : 0;
    if (Math.abs(g.shares) < 1e-9) g.shares = 0;
    return g;
  });
  return { list, unvested: unvested.sort((a, b) => a.date.localeCompare(b.date)) };
}
/** 跟試算表要持股與最新股價（GOOGLEFINANCE）；force＝不管多久前更新過都重抓 */
async function invLoad(force) {
  if (!canOnline()) { if (force) toast('離線中，先顯示上次的股價'); return; }
  if (S.invLoading) return; S.invLoading = true; if (S.page === 'inv') renderInv();
  try {
    const ops = await DB.all('ops');
    if (ops.some(o => /^inv/.test(o.op))) await new Promise(r => { sync(); setTimeout(r, 1500); });
    const d = await api('invGet', { force: !!force }, 60000);
    const rest = (await DB.all('ops')).filter(o => /^inv/.test(o.op));
    const lots = d.lots.slice();
    rest.forEach(o => { if (o.op === 'invLot') { const i = lots.findIndex(x => x.id === o.lot.id); if (i >= 0) lots[i] = o.lot; else lots.push(o.lot); } else { const i = lots.findIndex(x => x.id === o.id); if (i >= 0) lots.splice(i, 1); } });
    S.inv = { lots, prices: d.prices || {}, fx: d.fx || {}, history: d.history || [], updated: d.updated || '', fetched: Date.now() };
    if (Array.isArray(d.brokers) && !rest.length && !(await DB.all('ops')).some(o => o.op === 'settings' && o.settings && o.settings.brokers)) { S.prefs.brokers = d.brokers; await persist('prefs'); }
    await persist('inv');
    if (force) toast('✓ 股價已更新');
  } catch (e) { if (force) toast('更新失敗：' + e.message, 4500); }
  S.invLoading = false; if (S.page === 'inv') renderInv();
}
/** 股票帳戶：設定裡建的＋交易裡出現過的 */
function brokerList() {
  const out = (S.prefs.brokers || []).map(b => b.name).filter(Boolean);
  (S.inv.lots || []).forEach(l => { if (l.broker && !out.includes(l.broker)) out.push(l.broker); });
  return out;
}
async function saveBrokers(list) {
  S.prefs.brokers = list; await persist('prefs');
  await DB.put('ops', { op: 'settings', settings: { brokers: list } });
}
/** 設定 → 股票帳戶 */
function renderBrokers() {
  const el = $('#bk-body'); if (!el) return;
  const list = brokerList();
  el.innerHTML = `<div class="form-group">${list.map(b => { const n = (S.inv.lots || []).filter(l => l.broker === b).length; const x = (S.prefs.brokers || []).find(y => y.name === b) || {};
      return `<button class="set-item" data-bk="${esc(b)}"><i style="background:#0a84ff" data-icon="trend"></i><span class="lbl">${esc(b)}</span><span class="v">${x.note ? esc(x.note) + '・' : ''}${n} 筆</span><span class="chev">›</span></button>`; }).join('')}
    <button class="set-item" id="bk-add"><i style="background:#34c759" data-icon="plus"></i><span class="lbl">新增股票帳戶</span><span class="chev">›</span></button></div>
    <div class="sec-note">股票帳戶用在「資產」頁，例如永豐、Fidelity、樂天證券。持股在資產頁按右下角 ＋ 輸入。</div>`;
  hydrate(el);
  $$('[data-bk]', el).forEach(b => b.onclick = () => openBroker(b.dataset.bk));
  $('#bk-add').onclick = () => openBroker();
}
function openBroker(name) {
  const b = (S.prefs.brokers || []).find(x => x.name === name) || (name ? { name, note: '' } : null);
  const n = name ? (S.inv.lots || []).filter(l => l.broker === name).length : 0;
  const done = () => { renderBrokers(); showPane('brokers', '股票帳戶'); if (S.page === 'inv') renderInv(); };
  showDyn(b ? '編輯股票帳戶' : '新增股票帳戶', `
    <div class="form-group">
      <div class="frow"><label>帳戶名稱</label><input id="bk-name" value="${esc(b ? b.name : '')}" placeholder="例：永豐、Fidelity、樂天證券"></div>
      <div class="frow"><label>備註</label><input id="bk-note" value="${esc(b ? b.note || '' : '')}" placeholder="帳號末幾碼、用途…（選填）"></div>
    </div>
    ${b && n ? `<div class="hint">這個帳戶有 ${n} 筆交易，改名會一起更新。要刪除帳戶請先刪掉或移走裡面的持股。</div>` : ''}
    <div style="display:flex;gap:10px;margin-top:12px">${b ? `<button class="btn danger" id="bk-del" ${n ? 'disabled' : ''}>刪除</button>` : ''}<button class="btn" style="flex:1" id="bk-save">儲存</button></div>`, 'brokers');
  if (!b) setTimeout(() => $('#bk-name').focus(), 250);
  $('#bk-save').onclick = async () => {
    const nm = $('#bk-name').value.trim(); if (!nm) return toast('請填帳戶名稱');
    if (nm !== (b && b.name) && brokerList().includes(nm)) return toast('已經有這個帳戶');
    // 保持原本的順序：改名就原地替換，新增接在最後
    const list = brokerList().map(x => (S.prefs.brokers || []).find(y => y.name === x) || { name: x, note: '' });
    const item = { name: nm, note: $('#bk-note').value.trim() };
    const i = b ? list.findIndex(x => x.name === b.name) : -1;
    if (i >= 0) list[i] = item; else list.push(item);
    if (b && nm !== b.name) {
      (S.inv.lots || []).forEach(l => { if (l.broker === b.name) l.broker = nm; });
      await persist('inv'); await DB.put('ops', { op: 'invBroker', from: b.name, to: nm });
    }
    await saveBrokers(list); done(); renderSync(); sync(); toast('已儲存');
  };
  if (b) $('#bk-del').onclick = async () => {
    if (n) return;
    if (!await askConfirm(`刪除「${b.name}」？`)) return;
    await saveBrokers((S.prefs.brokers || []).filter(x => x.name !== b.name)); done(); renderSync(); sync(); toast('已刪除');
  };
}
function invMoney(v, cur) {
  if (cur === 'USD') return (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return money(v, cur);
}
const invPct = (a, b) => b ? (a / b * 100) : 0;
const plCls = v => v > 0.0001 ? 'inc' : v < -0.0001 ? 'exp' : '';
const sgn = (v, cur) => (v > 0 ? '+' : '') + invMoney(v, cur);
function invChart(hist, D) {
  const pts = hist.filter(h => h.total > 0).slice(-180).map(h => [h.date, invConv(h.total, 'JPY', D)]);
  if (pts.length < 2) return `<div class="hint" style="margin:6px 0 0">每天第一次打開資產頁會記下當天總市值，累積兩天以上就會畫出走勢。</div>`;
  const W = 600, H = 150, ys = pts.map(p => p[1]), mn = Math.min(...ys), mx = Math.max(...ys), rg = (mx - mn) || mx || 1;
  const xy = pts.map((p, i) => [(i / (pts.length - 1)) * W, H - 12 - ((p[1] - mn) / rg) * (H - 30)]);
  const d = xy.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" class="inv-chart" preserveAspectRatio="none"><path d="${d} L${W} ${H} L0 ${H} Z" fill="color-mix(in srgb, var(--brand) 14%, transparent)"/><path d="${d}" fill="none" stroke="var(--brand)" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>
    <div class="inv-chart-l"><span>${fmtMD(pts[0][0])}</span><span>高 ${invMoney(mx, D)}・低 ${invMoney(mn, D)}</span><span>${fmtMD(pts[pts.length - 1][0])}</span></div>`;
}
function renderInv() {
  const el = $('#inv-body'); if (!el) return;
  const D = S.prefs.invCur || 'JPY';
  const { list, unvested } = invCalc();
  const held = list.filter(g => g.shares > 0 || g.lots.length);
  const tot = held.reduce((a, g) => a + invConv(g.value, g.currency, D), 0);
  const day = held.reduce((a, g) => a + invConv(g.day, g.currency, D), 0);
  const pl = held.filter(g => !g.noCost).reduce((a, g) => a + invConv(g.pl, g.currency, D), 0);
  const cost = held.filter(g => !g.noCost).reduce((a, g) => a + invConv(g.cost, g.currency, D), 0);
  const unv = unvested.reduce((a, l) => { const p = ((S.inv.prices || {})[l.symbol] || {}).price || 0; return a + invConv(l.shares * p, l.currency || invCurOf(l.symbol), D); }, 0);
  const yr = today().slice(0, 4);
  const vestY = (S.inv.lots || []).filter(l => l.type === 'RSU歸屬' && l.date <= today() && l.date.startsWith(yr));
  const vestInc = vestY.reduce((a, l) => a + l.shares * (l.fmv || 0) * (l.fx || fxOf(l.currency || 'USD')), 0);
  const esppY = (S.inv.lots || []).filter(l => l.type === 'ESPP購買' && l.date.startsWith(yr));
  const esppInc = esppY.reduce((a, l) => a + l.shares * Math.max(0, (l.fmv || 0) - l.price) * (l.fx || fxOf(l.currency || 'USD')), 0);
  const needFmv = (S.inv.lots || []).filter(l => l.type === 'RSU歸屬' && l.date <= today() && !l.fmv);
  const brokers = brokerList().concat([...new Set(held.map(g => g.broker))].filter(b => !brokerList().includes(b)));
  const noFx = held.some(g => !fxOf(g.currency)) || !fxOf(D);
  el.innerHTML = `
    <div class="hero inv-hero">
      <div class="lbl"><span>股票資產</span><span class="inv-cur">${INV_CURS.map(c => `<button data-ic="${c}" class="${c === D ? 'on' : ''}">${c === 'JPY' ? '日圓' : c === 'TWD' ? '台幣' : '美金'}</button>`).join('')}</span></div>
      <div class="big num">${invMoney(tot, D)}</div>
      <div class="trio inv-trio">
        <div>今日<b class="num">${day ? sgn(day, D) : '—'}</b></div>
        <div>未實現損益<b class="num">${cost ? `${sgn(pl, D)}<small> ${invPct(pl, cost).toFixed(1)}%</small>` : '—'}</b></div>
        <div>未歸屬 RSU<b class="num">${unv ? invMoney(unv, D) : '—'}</b></div>
      </div>
      <div class="inv-upd">${S.invLoading ? '更新股價中…' : S.inv.updated ? `股價 ${esc(S.inv.updated)}（約延遲 20 分鐘）` : '還沒抓過股價'}<button id="inv-refresh" ${S.invLoading ? 'disabled' : ''}>${icon('refresh')}更新</button></div>
    </div>
    ${noFx && held.length ? `<div class="hint warn-hint">還沒有匯率，${D !== 'JPY' ? '換算' : ''}金額可能不完整，連線後按「更新」。</div>` : ''}
    ${!held.length && !unvested.length && !brokers.length ? `<div class="card empty"><span class="em">${icon('trend')}</span>還沒有持股<br><small>先到「設定 → 股票帳戶」新增帳戶（例如永豐、Fidelity），再按右下角的 ＋ 輸入目前持股。</small><br><button class="link" id="inv-start">開始設定</button></div>` : ''}
    ${brokers.map(b => { const gs = held.filter(g => g.broker === b).sort((x, y) => invConv(y.value, y.currency, 'JPY') - invConv(x.value, x.currency, 'JPY'));
      const sub = gs.reduce((a, g) => a + invConv(g.value, g.currency, D), 0);
      return `<div class="sec-h inv-broker-h"><h2>${esc(b)}</h2><span class="faint num">${gs.length ? invMoney(sub, D) : ''}</span></div>
      ${gs.length ? '' : `<div class="card empty" style="padding:16px"><small>這個帳戶還沒有持股</small><br><button class="link" data-bkhold="${esc(b)}">＋ 輸入目前持股</button></div>`}
      <div class="tx-group ${gs.length ? '' : 'hidden'}">${gs.map(g => `<button class="tx inv-row" data-hold="${esc(g.key)}"><div class="ico" style="background:${hashTint(g.symbol)}"><span class="sym">${esc(g.symbol.replace(/^.*:/, '').slice(0, 4))}</span></div>
        <div class="mid"><b>${esc(g.name || g.symbol)}</b><small>${esc(g.symbol)}・${+g.shares.toFixed(4)} 股・${g.price ? invMoney(g.price, g.currency) + (g.manual ? '（手動）' : '') : '<span class="exp">沒有股價</span>'}</small></div>
        <div class="amt"><b class="num">${invMoney(g.value, g.currency)}</b><small class="num ${plCls(g.pl)}">${g.cost && !g.noCost ? `${sgn(g.pl, g.currency)}（${invPct(g.pl, g.cost).toFixed(1)}%）` : ''}</small></div></button>`).join('')}</div>`; }).join('')}
    ${unvested.length || vestY.length || esppY.length || needFmv.length ? `<div class="card inv-rsu"><h3>RSU・ESPP <button class="link" id="inv-sched2">＋ 歸屬排程</button></h3>
      ${needFmv.length ? `<button class="inv-warn" data-lot="${esc(needFmv[0].id)}">${icon('alert')}<span>${needFmv.length} 筆 RSU 已歸屬但還沒填歸屬日市價／預扣股數，點這裡補上</span></button>` : ''}
      ${unvested.length ? `<div class="stat-row"><span>下次歸屬</span><b class="num">${fmtMD(unvested[0].date)}・${unvested[0].shares} 股</b></div>
        <div class="inv-sched">${unvested.slice(0, 8).map(l => { const p = ((S.inv.prices || {})[l.symbol] || {}).price || 0; return `<button data-lot="${esc(l.id)}"><span>${l.date}</span><span>${esc(l.symbol)} ${l.shares} 股</span><span class="num">${p ? '≈ ' + invMoney(l.shares * p, l.currency || invCurOf(l.symbol)) : ''}</span></button>`; }).join('')}${unvested.length > 8 ? `<div class="hint">還有 ${unvested.length - 8} 期…</div>` : ''}</div>` : ''}
      <div class="stat-row"><span>${yr} 年 RSU 歸屬所得（參考）</span><b class="num">${yen(vestInc)}</b></div>
      <div class="stat-row"><span>${yr} 年 ESPP 折扣利益（參考）</span><b class="num">${yen(esppInc)}</b></div>
      <div class="hint" style="margin:6px 0 0">依歸屬／購買當天市價與匯率計算，報稅前請以 Fidelity 的年度報表為準。</div></div>` : ''}
    ${held.length ? `<div class="card"><h3>資產走勢 <span class="faint" style="font-size:12px;font-weight:600">${D}</span></h3>${invChart(S.inv.history || [], D)}</div>` : ''}
    <div class="hint" style="margin:6px 8px 16px">總額可以切換日圓／台幣／美金；點進個股會用它原本的幣別顯示。股價來自 Google 試算表的 GOOGLEFINANCE。</div>`;
  hydrate(el);
  fitBig($('.hero .big', el));
  $$('[data-ic]', el).forEach(b => b.onclick = () => { S.prefs.invCur = b.dataset.ic; persist('prefs'); renderInv(); });
  $('#inv-refresh').onclick = () => invLoad(true);
  if ($('#inv-sched2')) $('#inv-sched2').onclick = () => openRsuSched();
  if ($('#inv-start')) $('#inv-start').onclick = () => (brokerList().length ? openLot({ type: '持股' }, true) : openSettings('brokers'));
  $$('[data-hold]', el).forEach(b => b.onclick = () => openHolding(b.dataset.hold));
  $$('[data-bkhold]', el).forEach(b => b.onclick = () => openLot({ type: '持股', broker: b.dataset.bkhold }, true));

  $$('[data-lot]', el).forEach(b => b.onclick = () => openLot((S.inv.lots || []).find(l => l.id === b.dataset.lot)));
}
function openHolding(key) {
  const g = invCalc().list.find(x => x.key === key); if (!g) return;
  const C = g.currency, p = (S.inv.prices || {})[g.symbol] || {};
  openSheet('detail', g.name || g.symbol, `
    <div class="form-group">
      <div class="stat-row"><span>代號・券商</span><b>${esc(g.symbol)}・${esc(g.broker)}</b></div>
      <div class="stat-row"><span>持有股數</span><b class="num">${+g.shares.toFixed(4)} 股</b></div>
      <div class="stat-row"><span>現價</span><b class="num">${g.price ? invMoney(g.price, C) : '—'}${g.prev ? ` <small class="${plCls(g.price - g.prev)}">${sgn(g.price - g.prev, C)}</small>` : ''}</b></div>
      <div class="stat-row"><span>市值</span><b class="num">${invMoney(g.value, C)}</b></div>
      ${g.noCost ? `<div class="stat-row"><span>成本</span><b class="faint">沒填平均成本，不計算損益</b></div>` : `<div class="stat-row"><span>成本（取得日市價）</span><b class="num">${invMoney(g.cost, C)}</b></div>
      <div class="stat-row"><span>未實現損益</span><b class="num ${plCls(g.pl)}">${sgn(g.pl, C)}${g.cost ? `（${invPct(g.pl, g.cost).toFixed(1)}%）` : ''}</b></div>`}
      ${g.day ? `<div class="stat-row"><span>今日</span><b class="num ${plCls(g.day)}">${sgn(g.day, C)}</b></div>` : ''}
      ${g.realized ? `<div class="stat-row"><span>已實現損益</span><b class="num ${plCls(g.realized)}">${sgn(g.realized, C)}</b></div>` : ''}
      ${C !== 'JPY' && fxOf(C) ? `<div class="stat-row"><span>約合日圓</span><b class="num">${yen(g.value * fxOf(C))}</b></div>` : ''}
    </div>
    <div class="form-group"><div class="frow"><label>手動股價</label><input id="hp-price" inputmode="decimal" placeholder="${p.auto ? '自動抓得到，不用填' : 'GOOGLEFINANCE 抓不到時填這裡'}" value="${p.manual || ''}"><button class="mini-btn" id="hp-save">儲存</button></div></div>
    <div class="set-h">交易紀錄</div>
    <div class="form-group">${g.lots.slice().reverse().map(l => `<button class="store-item" data-lot="${esc(l.id)}"><div class="ico">${icon(LOT_T[l.type] ? LOT_T[l.type][1] : 'tag')}</div><div><b>${LOT_T[l.type] ? LOT_T[l.type][0] : esc(l.type)}・${l.shares} 股</b><small>${l.date}・${l.type === 'RSU歸屬' ? `市價 ${invMoney(l.fmv || 0, C)}${l.withheld ? `・預扣 ${l.withheld} 股` : ''}` : l.type === 'ESPP購買' ? `購買價 ${invMoney(l.price, C)}・市價 ${invMoney(l.fmv || 0, C)}` : l.type === '持股' ? (l.price ? '平均成本 ' + invMoney(l.price, C) : '未填成本') : invMoney(l.price, C)}${l.note ? '・' + esc(l.note) : ''}</small></div><span class="inv-lot-edit">${icon('pencil')}</span></button>`).join('')}</div>
    <div class="hint" style="margin:-6px 4px 12px">點一筆可以編輯股數、成本或刪除。</div>
    <div style="display:flex;gap:10px;margin-bottom:10px"><button class="btn sec" style="flex:1" id="hp-buy">${icon('plus')} 買入／歸屬</button><button class="btn sec" style="flex:1" id="hp-sell">${icon('transfer')} 賣出</button></div>
    <button class="btn danger" id="hp-delAll" style="width:100%">${icon('trash')} 刪除這檔股票</button>`);
  $$('#d-body [data-lot]').forEach(b => b.onclick = () => openLot(g.lots.find(l => l.id === b.dataset.lot)));
  $('#hp-delAll').onclick = async () => {
    if (!await askConfirm(`刪除「${g.name || g.symbol}」在 ${g.broker} 的全部 ${g.lots.length} 筆紀錄？`)) return;
    const ids = new Set(g.lots.map(l => l.id));
    S.inv.lots = (S.inv.lots || []).filter(l => !ids.has(l.id)); await persist('inv');
    for (const id of ids) await DB.put('ops', { op: 'invDel', id });
    closeSheet('detail'); renderInv(); renderSync(); sync(); toast('已刪除');
  };
  $('#hp-buy').onclick = () => openLot({ broker: g.broker, symbol: g.symbol, name: g.name, currency: C, type: /fidelity/i.test(g.broker) ? 'RSU歸屬' : '買入' }, true);
  $('#hp-sell').onclick = () => openLot({ broker: g.broker, symbol: g.symbol, name: g.name, currency: C, type: '賣出', price: g.price }, true);
  $('#hp-save').onclick = async () => {
    const v = parseFloat($('#hp-price').value);
    if (!canOnline()) return toast('需要連線才能儲存股價');
    try { busy(true, '儲存中…'); const d = await api('invPrice', { symbol: g.symbol, price: v || '' }); S.inv.prices = d.prices; S.inv.fx = d.fx; S.inv.history = d.history; await persist('inv'); busy(false); closeSheet('detail'); renderInv(); toast('✓ 已儲存'); }
    catch (e) { busy(false); toast('儲存失敗：' + e.message, 4000); }
  };
}
/** 台股賣出：手續費 0.1425%（最低 20 元）、證交稅 股票 0.3%／ETF 0.1%；其他市場預設 0 */
function sellCosts(sym, cur, gross) {
  if (cur !== 'TWD' || !(gross > 0)) return { fee: 0, tax: 0 };
  return { fee: Math.max(20, Math.floor(gross * 0.001425)), tax: Math.floor(gross * (/^00/.test(sym) ? 0.001 : 0.003)) };
}
/** 某次賣出當下的平均成本（只看同帳戶同代號、日期在這之前的交易） */
function avgCostAt(sell) {
  const t = today();
  const lots = (S.inv.lots || []).filter(l => l.id !== sell.id && (l.broker || '') === (sell.broker || '') && l.symbol === sell.symbol && l.date <= sell.date && !(l.type === 'RSU歸屬' && l.date > t))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  let sh = 0, cost = 0, noCost = false;
  lots.forEach(l => {
    if (l.type === '賣出') { const avg = sh ? cost / sh : 0; cost -= avg * l.shares; sh -= l.shares; }
    else if (l.type === 'RSU歸屬') { const n = l.shares - (l.withheld || 0); sh += n; cost += n * (l.fmv || 0); if (!l.fmv) noCost = true; }
    else if (l.type === 'ESPP購買') { sh += l.shares; cost += l.shares * (l.fmv || l.price); }
    else { sh += l.shares; cost += l.shares * l.price; if (l.type === '持股' && !l.price) noCost = true; }
  });
  return { avg: sh > 0 ? cost / sh : 0, noCost: noCost || !(sh > 0) };
}
/** 賣出的錢記進入帳帳戶：本金（不算收入）＋已實現損益（賺＝收入、賠＝支出），手續費與交易稅已扣掉 */
function sellBreakdown(l) {
  const gross = l.shares * l.price, net = gross - (l.fee || 0) - (l.tax || 0);
  const { avg, noCost } = avgCostAt(l);
  const cost = noCost ? net : avg * l.shares;
  return { gross, net, cost, pl: noCost ? 0 : net - cost, noCost };
}
const accCurOf = a => a.currency === 'TWD' || accRegion(a) === 'tw' ? 'TWD' : (a.currency || 'JPY');
async function syncSellTx(l) {
  const idA = 'SLA' + l.id, idB = 'SLB' + l.id;
  const del = async id => { if (S.txs.some(x => x.id === id)) await localDeleteTx(id); };
  const acc = l.type === '賣出' && l.acct && accMap()[l.acct];
  if (!acc) { await del(idA); await del(idB); return; }
  const ac = accCurOf(acc);
  const conv = v => l.currency === ac ? v : ac === 'JPY' && l.fx ? v * l.fx : invConv(v, l.currency, ac);
  const rate = ac === 'TWD' ? ((S.rates[l.date] && S.rates[l.date].rate) || latestRate()) : 1;
  const b = sellBreakdown(l);
  const ic = cats('收入').find(c => /投資/.test(c.name)) || cats('收入').find(c => /其他/.test(c.name)) || cats('收入')[0];
  const ec = cats('支出').find(c => /投資/.test(c.name)) || cats('支出').find(c => c.name === '其他') || cats('支出').slice(-1)[0];
  const nm = l.name || l.symbol, cur0 = l.currency;
  const sy = cur0 === 'TWD' ? 'NT$' : cur0 === 'USD' ? 'US$' : '¥', fm = v => sy + (Math.round(v * 100) / 100).toLocaleString();
  const costs = [l.fee ? '手續費 ' + fm(l.fee) : '', l.tax ? '交易稅 ' + fm(l.tax) : ''].filter(Boolean).join('、');
  const fx = l.currency !== ac ? `（${l.currency} ${+(b.net).toFixed(2)}）` : '';
  const base = { date: l.date, currency: ac, rate, createdAt: Date.now(), store: l.broker || '', items: [], trip: '', source: '股票賣出', toAccount: '', account: l.acct };
  const A = Math.round(conv(b.cost));
  await localSaveTx(Object.assign({}, base, { id: idA, type: '收入', category: ic ? ic.name : '利息/投資', sub: '賣出本金', original: A, jpy: Math.round(A * rate), excl: '1',
    note: `${nm} 賣出 ${l.shares} 股・本金（不算收入）${b.noCost ? '・沒有成本資料，不計損益' : ''}${fx}` }), S.txs.some(x => x.id === idA));
  const P = Math.round(conv(Math.abs(b.pl)));
  if (!P) { await del(idB); return; }
  await localSaveTx(Object.assign({}, base, { id: idB, type: b.pl > 0 ? '收入' : '支出', category: b.pl > 0 ? (ic ? ic.name : '利息/投資') : (ec ? ec.name : '其他'), sub: b.pl > 0 ? '已實現獲利' : '投資損失',
    original: P, jpy: Math.round(P * rate), excl: '0', note: `${nm} 賣出 ${l.shares} 股・已實現${b.pl > 0 ? '獲利' : '損失'}${costs ? '（已扣' + costs + '）' : ''}` }), S.txs.some(x => x.id === idB));
}
/** 同帳戶同代號的賣出都重算一次（前面的買入改了，平均成本就會變） */
async function resyncSells(broker, symbol, skipId) {
  for (const x of (S.inv.lots || []).filter(x => x.type === '賣出' && x.acct && x.id !== skipId && (x.broker || '') === (broker || '') && x.symbol === symbol)) await syncSellTx(x);
}
async function saveLot(l) {
  const lots = S.inv.lots = S.inv.lots || [];
  const i = lots.findIndex(x => x.id === l.id); if (i >= 0) lots[i] = l; else lots.push(l);
  await persist('inv'); await DB.put('ops', { op: 'invLot', lot: l });
}
function openLot(l, preset) {
  const isNew = !l || !l.id;
  l = Object.assign({ type: (S.inv.lots || []).length ? '買入' : '持股', broker: '', symbol: '', name: '', currency: '', date: today(), shares: '', price: '', fmv: '', withheld: '', fx: '', note: '', fee: '', tax: '', acct: '' }, l || {});
  const brokers = brokerList();
  if (l.broker && !brokers.includes(l.broker)) brokers.push(l.broker);
  openSheet('detail', isNew ? '新增交易' : '編輯交易', `
    <div class="seg" id="lt-type" style="margin-bottom:12px">${Object.keys(LOT_T).map(k => `<button data-lt="${k}" class="${k === l.type ? 'on' : ''}">${{ '持股': '目前持股', 'RSU歸屬': 'RSU', 'ESPP購買': 'ESPP' }[k] || LOT_T[k][0]}</button>`).join('')}</div>
    <div class="form-group">
      <div class="frow"><label>股票帳戶</label><select id="lt-brokerSel">${brokers.map(b => `<option ${b === l.broker ? 'selected' : ''}>${esc(b)}</option>`).join('')}<option value="__new" ${!brokers.length ? 'selected' : ''}>＋ 新增帳戶…</option></select></div>
      <div class="frow ${brokers.length ? 'hidden' : ''}" id="lt-brokerNew"><label>新帳戶名稱</label><input id="lt-broker" value="" placeholder="例：永豐、Fidelity"></div>
      <div class="frow"><label>代號</label><input id="lt-sym" value="${esc(l.symbol)}" placeholder="台股填數字（2330），美股填代號" autocapitalize="characters"></div>
      <div class="frow"><label>名稱</label><input id="lt-name" value="${esc(l.name)}" placeholder="選填，會自動抓"></div>
      <div class="frow"><label>幣別</label><select id="lt-cur">${['USD', 'TWD', 'JPY'].map(c => `<option ${c === (l.currency || invCurOf(l.symbol)) ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
      <div class="frow"><label id="lt-dateL">日期</label><input type="date" id="lt-date" value="${l.date}"></div>
      <div class="frow"><label id="lt-sharesL">股數</label><input id="lt-shares" inputmode="decimal" value="${l.shares}"></div>
      <div class="frow" id="lt-priceR"><label id="lt-priceL">成交價</label><input id="lt-price" inputmode="decimal" value="${l.price || ''}"></div>
      <div id="lt-sellBox">
        <div class="frow"><label>手續費</label><input id="lt-fee" inputmode="decimal" value="${l.fee || ''}" placeholder="自動計算"></div>
        <div class="frow"><label>交易稅</label><input id="lt-tax" inputmode="decimal" value="${l.tax || ''}" placeholder="自動計算"></div>
        <div class="frow"><label>入帳帳戶</label><select id="lt-acct"></select></div>
      </div>
      <div class="frow" id="lt-fmvR"><label id="lt-fmvL">市價</label><input id="lt-fmv" inputmode="decimal" value="${l.fmv || ''}"></div>
      <div class="frow" id="lt-whR"><label>預扣股數</label><input id="lt-wh" inputmode="decimal" placeholder="為了繳稅被賣掉的股數" value="${l.withheld || ''}"></div>
      <div class="frow" id="lt-fxR"><label>匯率</label><input id="lt-fx" inputmode="decimal" placeholder="1 原幣＝? 日圓，空白會自動查" value="${l.fx || ''}"></div>
      <div class="frow"><label>備註</label><input id="lt-note" value="${esc(l.note)}" placeholder="手續費、Grant 編號…（選填）"></div>
    </div>
    <div class="form-group hidden" id="lt-sellSum"></div>
    <div class="hint" id="lt-hint"></div>
    <button class="link hidden" id="lt-toSched" style="margin:6px 4px 0">未來還有好幾期？用「RSU 歸屬排程」一次建立 ›</button>
    <div style="display:flex;gap:10px;margin-top:12px">${!isNew ? `<button class="btn danger" id="lt-del">刪除</button>` : ''}<button class="btn" style="flex:1" id="lt-save">儲存</button></div>`);
  let type = l.type;
  const upd = () => {
    $$('#lt-type [data-lt]').forEach(b => b.classList.toggle('on', b.dataset.lt === type));
    const rsu = type === 'RSU歸屬', espp = type === 'ESPP購買';
    $('#lt-priceR').classList.toggle('hidden', rsu);
    $('#lt-toSched').classList.toggle('hidden', !rsu || !isNew);
    $('#lt-fmvR').classList.toggle('hidden', !rsu && !espp);
    $('#lt-whR').classList.toggle('hidden', !rsu);
    $('#lt-fxR').classList.toggle('hidden', $('#lt-cur').value === 'JPY');
    const hold = type === '持股';
    $('#lt-priceL').textContent = espp ? '購買價' : type === '賣出' ? '賣出價' : hold ? '平均成本' : '成交價';
    $('#lt-price').placeholder = hold ? '選填，填了才算損益' : '';
    $('#lt-fmvL').textContent = rsu ? '歸屬日市價' : '購買日市價';
    $('#lt-dateL').textContent = rsu ? '歸屬日' : espp ? '購買日' : hold ? '截至日期' : '日期';
    $('#lt-sharesL').textContent = rsu ? '歸屬股數' : hold ? '目前股數' : '股數';
    $('#lt-fxR').classList.toggle('hidden', $('#lt-cur').value === 'JPY' || hold);
    $('#lt-sellBox').classList.toggle('hidden', type !== '賣出');
    sellCalc();
    $('#lt-hint').textContent = hold ? '直接輸入現在帳戶裡有幾股就好，不用補過去的交易。平均成本可以看券商 App 的庫存頁（RSU 可以填歸屬時的市價，或空白）。之後有買賣、新的歸屬再另外記。' : rsu ? '歸屬股數填總數（含預扣）。日期在未來的會列為「未歸屬」，到期後補上市價與預扣股數。' : espp ? '購買價是折扣後的價格；市價用來計算折扣利益與成本。' : type === '賣出' ? '賣出的錢會記進入帳帳戶：本金不算收入，只有扣掉手續費和稅之後的獲利算收入（賠錢算支出）。台股手續費以 0.1425%（最低 20 元）、證交稅以股票 0.3%／ETF 0.1% 自動計算，有折扣可以直接改。' : '';
  };
  // ---- 賣出：手續費、交易稅、入帳帳戶 ----
  const auto0 = sellCosts(l.symbol, l.currency, (Number(l.shares) || 0) * (Number(l.price) || 0));
  let feeTouched = !!l.fee && l.fee !== auto0.fee, taxTouched = !!l.tax && l.tax !== auto0.tax;
  const sellAccKey = 'kakeibo-sellAcct';
  const accOpts = () => {
    const cur = $('#lt-cur').value, bk = $('#lt-brokerSel').value;
    let mem = {}; try { mem = JSON.parse(localStorage.getItem(sellAccKey) || '{}'); } catch (e) {}
    const list = visibleAccounts().filter(a => a.type !== '信用卡' && a.type !== '貸款');
    const sel = isNew && !$('#lt-acct').dataset.touched ? (mem[bk] || (cur === 'USD' ? '' : (list.find(a => accCurOf(a) === cur) || {}).name) || '') : ($('#lt-acct').value || l.acct || '');
    $('#lt-acct').innerHTML = `<option value="">不記帳（只算損益）</option>` + list.map(a => `<option value="${esc(a.name)}" ${a.name === sel ? 'selected' : ''}>${esc(a.name)}${accCurOf(a) === 'TWD' ? '（台幣）' : ''}</option>`).join('')
      + (sel && !list.some(a => a.name === sel) ? `<option selected value="${esc(sel)}">${esc(sel)}</option>` : '');
  };
  const sellCalc = () => {
    const box = $('#lt-sellSum'); if (!box) return;
    if (type !== '賣出') { box.classList.add('hidden'); return; }
    const sym = normSym($('#lt-sym').value), cur = $('#lt-cur').value, sh = parseFloat($('#lt-shares').value) || 0, pr = parseFloat($('#lt-price').value) || 0;
    const auto = sellCosts(sym, cur, sh * pr);
    if (!feeTouched) $('#lt-fee').value = auto.fee || ''; if (!taxTouched) $('#lt-tax').value = auto.tax || '';
    if (!(sh > 0 && pr > 0)) { box.classList.add('hidden'); return; }
    const bsel = $('#lt-brokerSel').value;
    const b = sellBreakdown({ id: l.id, broker: bsel === '__new' ? $('#lt-broker').value.trim() : bsel, symbol: sym, date: $('#lt-date').value || today(), shares: sh, price: pr, fee: parseFloat($('#lt-fee').value) || 0, tax: parseFloat($('#lt-tax').value) || 0 });
    const m = v => (cur === 'TWD' ? 'NT$' : cur === 'USD' ? 'US$' : '¥') + (Math.round(v * 100) / 100).toLocaleString();
    box.classList.remove('hidden');
    box.innerHTML = `<div class="kv"><span>賣出金額</span><span class="num">${m(b.gross)}</span></div>
      <div class="kv"><span>手續費＋交易稅</span><span class="num">−${m(b.gross - b.net)}</span></div>
      <div class="kv"><span>實收（入帳）</span><span class="num">${m(b.net)}</span></div>
      <div class="kv"><span>成本（不算收入）</span><span class="num">${b.noCost ? '沒有成本資料' : m(b.cost)}</span></div>
      <div class="kv"><span>已實現損益</span><span class="num ${b.pl < 0 ? 'exp' : 'inc'}">${b.noCost ? '—' : (b.pl < 0 ? '−' : '+') + m(Math.abs(b.pl))}</span></div>`;
  };
  accOpts();
  $('#lt-acct').onchange = () => { $('#lt-acct').dataset.touched = '1'; };
  $('#lt-fee').oninput = () => { feeTouched = $('#lt-fee').value !== ''; sellCalc(); };
  $('#lt-tax').oninput = () => { taxTouched = $('#lt-tax').value !== ''; sellCalc(); };
  ['#lt-shares', '#lt-price', '#lt-date'].forEach(k => $(k).addEventListener('input', sellCalc));
  $$('#lt-type [data-lt]').forEach(b => b.onclick = () => {
    type = b.dataset.lt; upd();
    // RSU／ESPP 通常在 Fidelity 這類帳戶：新增時自動切過去
    if (isNew && /RSU|ESPP/.test(type)) { const f = $$('#lt-brokerSel option').find(o => /fidelity|schwab|e\*?trade|morgan/i.test(o.value)); if (f) { $('#lt-brokerSel').value = f.value; $('#lt-brokerNew').classList.add('hidden'); } }
  });
  $('#lt-cur').onchange = () => { upd(); accOpts(); };
  $('#lt-sym').onchange = () => { const s = normSym($('#lt-sym').value); $('#lt-sym').value = s; $('#lt-cur').value = invCurOf(s); const p = (S.inv.prices || {})[s]; $('#lt-name').placeholder = p && p.name ? p.name : '選填，會自動抓'; upd(); };
  upd();
  $('#lt-toSched').onclick = () => openRsuSched();
  $('#lt-brokerSel').onchange = () => { accOpts(); sellCalc(); const nw = $('#lt-brokerSel').value === '__new'; $('#lt-brokerNew').classList.toggle('hidden', !nw); if (nw) $('#lt-broker').focus(); };
  if (isNew && !preset) setTimeout(() => $('#lt-sym').focus(), 250);
  let saving = false;
  $('#lt-save').onclick = async () => {
    if (saving) return;
    const sym = normSym($('#lt-sym').value), sh = parseFloat($('#lt-shares').value), cur = $('#lt-cur').value;
    const bsel = $('#lt-brokerSel').value, broker = bsel === '__new' ? $('#lt-broker').value.trim() : bsel;
    if (!broker) return toast('請選股票帳戶');
    if (!sym) return toast('請填代號');
    if (!(sh > 0)) return toast('請填股數');
    const n = { id: l.id || newId(), type, broker, symbol: sym, name: $('#lt-name').value.trim(), currency: cur, date: $('#lt-date').value || today(),
      shares: sh, price: type === 'RSU歸屬' ? 0 : parseFloat($('#lt-price').value) || 0, fmv: parseFloat($('#lt-fmv').value) || 0, withheld: parseFloat($('#lt-wh').value) || 0,
      fx: parseFloat($('#lt-fx').value) || 0, note: $('#lt-note').value.trim(),
      fee: type === '賣出' ? parseFloat($('#lt-fee').value) || 0 : 0, tax: type === '賣出' ? parseFloat($('#lt-tax').value) || 0 : 0, acct: type === '賣出' ? $('#lt-acct').value : '' };
    if (type !== 'RSU歸屬' && type !== '持股' && !n.price) return toast('請填' + $('#lt-priceL').textContent);
    // 同帳戶同代號已經有「目前持股」：改成更新那一筆，不要重複
    if (isNew && type === '持股') { const ex = (S.inv.lots || []).find(x => x.type === '持股' && x.broker === broker && x.symbol === sym); if (ex && await askConfirm(`${broker} 已經有 ${sym} 的目前持股（${ex.shares} 股），要改成 ${sh} 股嗎？\n（取消＝另外再加一筆）`)) n.id = ex.id; }
    saving = true; $('#lt-save').disabled = true;
    if (bsel === '__new' && !(S.prefs.brokers || []).some(x => x.name === broker)) await saveBrokers((S.prefs.brokers || []).concat([{ name: broker, note: '' }]));
    if (cur !== 'JPY' && !n.fx && n.date <= today() && canOnline()) { try { n.fx = (await api('rate', { date: n.date, currency: cur }, 15000)).rate; } catch (e) {} }
    const fresh = !(S.inv.prices || {})[sym];
    await saveLot(n);
    if (n.type === '賣出' && n.acct) { try { const mem = JSON.parse(localStorage.getItem(sellAccKey) || '{}'); mem[broker] = n.acct; localStorage.setItem(sellAccKey, JSON.stringify(mem)); } catch (e) {} }
    await syncSellTx(n); await resyncSells(broker, sym, n.id);
    if (!isNew && (l.broker !== broker || l.symbol !== sym)) await resyncSells(l.broker, l.symbol, n.id);
    closeSheet('detail'); renderInv(); renderSync(); toast(isNew ? '已新增' : n.type === '賣出' && n.acct ? `已更新，${n.acct} 已入帳` : '已更新');
    if (isNew && n.type === '賣出' && n.acct) toast(`已記進 ${n.acct}`, 2200);
    if (fresh) invLoad(true); else sync();
  };
  if (!isNew) $('#lt-del').onclick = async () => {
    if (!await askConfirm('刪除這筆交易？')) return;
    S.inv.lots = (S.inv.lots || []).filter(x => x.id !== l.id); await persist('inv'); await DB.put('ops', { op: 'invDel', id: l.id });
    await syncSellTx(Object.assign({}, l, { type: '' })); await resyncSells(l.broker, l.symbol, l.id);
    closeSheet('detail'); renderInv(); renderSync(); sync(); toast('已刪除');
  };
}
/** RSU 歸屬排程：一次建立未來每一期（例如每 3 個月 25 股，共 12 期） */
function openRsuSched() {
  const last = (S.inv.lots || []).filter(l => l.type === 'RSU歸屬').slice(-1)[0] || {};
  openSheet('detail', 'RSU 歸屬排程', `
    <div class="hint" style="margin:4px 4px 12px">依 Grant 的歸屬時程一次建立每一期，日期還沒到的列在「未歸屬」。已經歸屬、現在還持有的股數請用「輸入目前持股」。到期後點該筆補上歸屬日市價與預扣股數。</div>
    <div class="form-group">
      <div class="frow"><label>股票帳戶</label><select id="rs-broker">${(() => { const bl = brokerList(); const def = last.broker || bl.find(x => /fidelity/i.test(x)) || bl[0] || 'Fidelity'; if (!bl.includes(def)) bl.push(def); return bl.map(x => `<option ${x === def ? 'selected' : ''}>${esc(x)}</option>`).join(''); })()}</select></div>
      <div class="frow"><label>代號</label><input id="rs-sym" value="${esc(last.symbol || '')}" placeholder="例：GOOGL" autocapitalize="characters"></div>
      <div class="frow"><label>每期股數</label><input id="rs-n" placeholder="例：28,28,27（每期不同用逗號分開）"></div>
      <div class="frow"><label>第一次歸屬日</label><input type="date" id="rs-d" value="${today()}"></div>
      <div class="frow"><label>間隔</label><select id="rs-m"><option value="1">每月</option><option value="3" selected>每 3 個月</option><option value="6">每 6 個月</option><option value="12">每年</option></select></div>
      <div class="frow" id="rs-kR"><label>期數</label><input id="rs-k" inputmode="numeric" value="4"></div>
      <div class="frow"><label>Grant 備註</label><input id="rs-note" placeholder="例：2026 Annual Grant（選填）"></div>
    </div>
    <div class="hint" id="rs-prev"></div>
    <button class="btn" id="rs-go" style="margin-top:12px">建立排程</button>`);
  const nums = () => nk($('#rs-n').value).split(/[,、\/\s]+/).map(Number).filter(x => x > 0);
  const kOf = () => { const ns = nums(); return ns.length > 1 ? ns.length : Math.min(60, parseInt($('#rs-k').value) || 0); };
  const dates = () => { const d0 = $('#rs-d').value, m = Number($('#rs-m').value), k = kOf(); const out = [];
    for (let i = 0; i < k; i++) { const d = new Date(d0 + 'T12:00:00'); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + i * m); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); out.push(d.toISOString().slice(0, 10)); } return out; };
  const shareOf = i => { const ns = nums(); return ns.length > 1 ? ns[i] : ns[0]; };
  const prev = () => { const ds = dates(), ns = nums(); $('#rs-kR').classList.toggle('hidden', ns.length > 1);
    $('#rs-prev').innerHTML = ds.length && ns.length ? `${ds.length} 期，共 ${+ds.reduce((a, _, i) => a + shareOf(i), 0).toFixed(4)} 股：<br>${ds.map((d, i) => `${d}　${shareOf(i)} 股`).join('<br>')}` : '每期一樣就填一個數字＋期數；每期不同（例如 28、28、27）就用逗號分開，期數會自動算。'; };
  ['#rs-d', '#rs-m', '#rs-k', '#rs-n'].forEach(s => $(s).oninput = $(s).onchange = prev); prev();
  $('#rs-go').onclick = async () => {
    const sym = normSym($('#rs-sym').value), ds = dates();
    if (!sym) return toast('請填代號'); if (!nums().length) return toast('請填每期股數'); if (!ds.length) return toast('請填期數');
    for (let i = 0; i < ds.length; i++) await saveLot({ id: newId(), type: 'RSU歸屬', broker: $('#rs-broker').value.trim(), symbol: sym, name: '', currency: invCurOf(sym), date: ds[i], shares: shareOf(i), price: 0, fmv: 0, withheld: 0, fx: 0, note: $('#rs-note').value.trim() });
    closeSheet('detail'); toast(`已建立 ${ds.length} 期`); renderInv(); renderSync(); invLoad(true);
  };
}

// ---------- 台灣：貸款（剩餘本金、期數、利率、寬限期 → 每月還款）----------
const LOAN_METHODS = { equal: '本息平均攤還', principal: '本金平均攤還' };
const loanOf = name => (S.prefs.loans || {})[name] || null;
/** 從基準日之後的第一個扣款日開始，排出每一期：寬限期內只繳利息；之後依還款方式攤還 */
function loanSchedule(L) {
  const out = []; if (!L || !(L.principal > 0) || !(L.periods > 0)) return out;
  const i = (Number(L.rate) || 0) / 100 / 12, day = Math.min(31, Math.max(1, Number(L.payDay) || 1));
  const dueIn = ym => closeDate(ym, day);
  let ym = (L.asOf || today()).slice(0, 7);
  if (dueIn(ym) <= (L.asOf || today())) ym = addMonths(ym, 1);
  let P = Number(L.principal), n = Math.round(L.periods), m = null, A = 0, base = 0;
  for (let k = 0; k < 600 && n > 0 && P > 0.5; k++) {
    const d = dueIn(ym), interest = Math.round(P * i);
    let principal = 0;
    if (!(L.graceEnd && d <= L.graceEnd)) {
      if (m == null) { m = n; base = P; A = i ? P * i / (1 - Math.pow(1 + i, -m)) : P / m; }
      principal = L.method === 'principal' ? Math.round(base / m) : Math.round(A) - interest;
      if (n === 1 || principal > P) principal = Math.round(P);
    }
    P -= principal;
    out.push({ date: d, principal, interest, pay: principal + interest, left: Math.max(0, Math.round(P)), grace: !principal && L.graceEnd && d <= L.graceEnd });
    n--; ym = addMonths(ym, 1);
  }
  return out;
}
function loanSummary(name) {
  const L = loanOf(name); if (!L) return null;
  const sc = loanSchedule(L), t = today();
  const next = sc.find(x => x.date > t) || null;
  const firstAfter = sc.find(x => !x.grace);
  return { L, sc, next, after: firstAfter ? firstAfter.pay : 0, end: sc.length ? sc[sc.length - 1].date : '', interest: sc.reduce((a, x) => a + x.interest, 0), left: sc.filter(x => x.date > t).length };
}
let loanBusy = false;
/** 扣款日到了就自動記帳：本金＝扣款帳戶轉到貸款（貸款餘額減少），利息＝支出。同一期只會記一次 */
async function runLoans() {
  if (loanBusy) return; loanBusy = true;
  try {
    const am = accMap(), t = today(), ids = new Set(S.txs.map(x => x.id));
    const ic = cats('支出').find(c => /利息|貸款|金融/.test(c.name));
    const tc = cats('振替').find(c => /還款|貸款/.test(c.name)) || cats('振替').find(c => c.name === '帳戶互轉') || cats('振替')[0];
    let n = 0;
    for (const [name, L] of Object.entries(S.prefs.loans || {})) {
      if (!am[name] || !L.payFrom || !am[L.payFrom]) continue;
      const cur = 'TWD'; // 房貸金額一律是台幣；從日圓帳戶扣時，App 依當天匯率換算
      for (const x of loanSchedule(L)) {
        if (x.date > t) break;
        const rate = cur === 'TWD' ? ((S.rates[x.date] && S.rates[x.date].rate) || latestRate()) : 1;
        const base = { date: x.date, currency: cur, rate, createdAt: Date.now() + n, store: '', items: [], trip: '', excl: '', source: '貸款自動', toAccount: '' };
        const kP = 'LNP' + hashStr(name + '|' + x.date), kI = 'LNI' + hashStr(name + '|' + x.date);
        if (x.principal > 0 && !ids.has(kP)) {
          await localSaveTx(Object.assign({}, base, { id: kP, type: '振替', category: tc ? tc.name : '帳戶互轉', original: x.principal, jpy: Math.round(x.principal * rate), account: L.payFrom, toAccount: name, toAmount: x.principal, note: `${name} 本金`, sub: '' }), false); n++;
        }
        if (x.interest > 0 && !ids.has(kI)) {
          await localSaveTx(Object.assign({}, base, { id: kI, type: '支出', category: ic ? ic.name : '其他', original: x.interest, jpy: Math.round(x.interest * rate), account: L.payFrom, note: `${name} 利息`, sub: '貸款利息' }), false); n++;
        }
      }
    }
    if (n) { await reload(); renderPage(); renderSync(); sync(); toast(`已自動記下貸款還款 ${n} 筆`, 2500); }
  } finally { loanBusy = false; }
}
/** 首頁（台灣區）：資產負債與貸款 */
function renderTwHome(b) {
  const el = $('#h-tw'); if (!el) return;
  if (REG() !== 'tw') { el.innerHTML = ''; return; }
  const tw = b.list.filter(a => accRegion(a) === 'tw' && visibleAccounts().some(v => v.name === a.name));
  const amt = a => Math.round(accRegAmt(a));
  const dep = tw.filter(a => a.type !== '信用卡' && a.type !== '貸款').reduce((s2, a) => s2 + amt(a), 0);
  const card = tw.filter(a => a.type === '信用卡').reduce((s2, a) => s2 + Math.min(0, amt(a)), 0);
  const loans = tw.filter(a => a.type === '貸款');
  const loanBal = loans.reduce((s2, a) => s2 + Math.min(0, amt(a)), 0);
  el.innerHTML = `<div class="card tw-sum">
      <div class="stat-row"><span>存款・現金</span><b class="num">${money(dep, 'TWD')}</b></div>
      <div class="stat-row"><span>信用卡未繳</span><b class="num ${card < 0 ? 'exp' : ''}">${money(card, 'TWD')}</b></div>
      ${loans.length ? `<div class="stat-row"><span>貸款餘額</span><b class="num exp">${money(loanBal, 'TWD')}</b></div>` : ''}
      <div class="stat-row tot"><span>台灣淨值</span><b class="num">${money(dep + card + loanBal, 'TWD')}</b></div>
    </div>
    ${loans.map(a => { const s2 = loanSummary(a.name);
      if (!s2) return `<button class="card loan-card" data-loan="${esc(a.name)}"><div class="lc-h"><b>${esc(a.name)}</b><span class="link">設定還款 ›</span></div><div class="hint" style="margin:4px 0 0">輸入剩餘金額、期數、利率與寬限期，就會自動算每月還款並在扣款日記帳。</div></button>`;
      const nx = s2.next, L = s2.L;
      return `<div class="card loan-card" data-loan="${esc(a.name)}" role="button" tabindex="0">
        <div class="lc-h"><b>${esc(a.name)}</b><span class="faint">${LOAN_METHODS[L.method] || LOAN_METHODS.equal}・年利率 ${L.rate}%</span></div>
        <div class="lc-n"><div><small>剩餘本金</small><b class="num">${money(-Math.min(0, amt(a)), 'TWD')}</b></div><div><small>${nx ? fmtMD(nx.date) + ' 扣款' : '已還清'}</small><b class="num">${nx ? money(nx.pay, 'TWD') : '—'}</b></div><div><small>剩餘</small><b class="num">${s2.left} 期</b></div></div>
        ${nx ? `<div class="hint" style="margin:6px 0 0">本期本金 ${money(nx.principal, 'TWD')}・利息 ${money(nx.interest, 'TWD')}${L.graceEnd && L.graceEnd >= today() ? `・寬限期到 ${L.graceEnd.replace(/-/g, '/')}，之後每月 ${money(s2.after, 'TWD')}` : ''}</div>` : ''}
        <label class="lc-pay" data-stop><span>扣款帳戶</span><select data-lpay="${esc(a.name)}" aria-label="${esc(a.name)} 的扣款帳戶">${loanPayOpts(L.payFrom)}</select></label>
        ${!L.payFrom ? '<div class="hint exp" style="margin:4px 0 0">還沒選扣款帳戶，扣款日不會自動記帳</div>' : ''}
      </div>`; }).join('')}`;
  $$('[data-loan]', el).forEach(x => { x.onclick = e => { if (e.target.closest('[data-stop]')) return; openSettings({ edit: x.dataset.loan }); }; x.onkeydown = e => { if (e.key === 'Enter' && e.target === x) openSettings({ edit: x.dataset.loan }); }; });
  $$('[data-lpay]', el).forEach(s => s.onchange = () => setLoanPayFrom(s.dataset.lpay, s.value));
}

// ---------- 版本更新紀錄 ----------
const APP_VER = '4.19.1';
const CHANGELOG = [
  ['4.19.1', '2026-12-24', ['修正電腦版設定選單選取後文字與圖示看不清楚的問題']],
  ['4.19', '2026-12-24', ['設定新增帳本管理中心，可檢查資料、整理店家別名、建立備份或復原刪除的交易']],
  ['4.18.2', '2026-12-23', ['修正斜線日期造成最近紀錄排序及明細漏列，從首頁查看全部可直接前往最新交易所在期間']],
  ['4.18.1', '2026-12-21', ['同步失敗時保留待重試操作，避免覆蓋本機紀錄', '更換連線時檢查待同步資料，支援原帳本更新連線碼', '完成離線快取後即可在本機讀取 PDF 帳單']],
  ['4.18', '2026-12-19', ['信用卡對帳可以完全不用 AI（預設開，設定 → 對帳・匯入明細）：日本信用卡 PDF 明細改在手機上直接讀，CSV 不用網路也能對帳', '明細的分類改用記過的店家、相似店名和常見店名規則判斷，不再呼叫 AI', '對帳畫面的「AI 幫我對帳」改成按了才跑；截圖或讀不懂的檔案會先問要不要交給 AI']],
  ['4.17', '2026-12-17', ['不是在 App 裡記的帳（Gemini、Gmail 自動記帳、直接改試算表）一律先進「待確認」，確認後才算進餘額和統計；可以勾選一次確認、點開修改，或刪除（需更新 Code.gs）']],
  ['4.16.1', '2026-12-16', ['每月支出上限新增「自動設定（一年中位數）」：依過去 12 個月每個分類每月花費的中位數自動填上限，套用前會先列出金額讓你確認', '每個分類旁邊顯示一年中位數供參考；可以一鍵清除全部上限']],
  ['4.16', '2026-12-16', ['新增「每月支出上限」：每個分類可以設每月上限（日本區、台灣區分開），用到 80% 和超過時記帳後會提醒，首頁顯示本期還剩多少、每天約可花多少', '記帳區間遇假日提前：起始日是週末或日本國定假日（含 12/31～1/3）時，改從前一個平日開始（設定 → 記帳區間，可關閉；需更新 Code.gs 讓月報同步）', '設定頁改成 IKURA 風格：線條分隔、單色圖示、窄體粗標題', '用詞統一：中文畫面的「振替」改成「轉帳」、「日幣」改成「日圓」，台灣區的收據稅別顯示「含稅」、店名範例改台灣的店，台灣區記帳不再出現ふるさと納税分類', '日本區補上沒翻到的日文：連線提示、出差頁說明、帳戶明細、信用卡額度、轉帳說明、月曆星期']],
  ['4.15.1', '2026-12-16', ['分析頁「支出分類（近 12 個月）」可以自選要看的分類（最多 6 個），點「前 5 大」回到預設；選擇會記在這台裝置']],
  ['4.15', '2026-12-16', ['明細頁的搜尋也能找功能：打「對帳」「房貸」「Key」等字，最上面直接出現功能入口', '設定頁最上面新增「找功能」搜尋框和「快速前往」：對帳、待確認、房貸、ふるさと納税、出差、AI 報告', '名稱統一為「對帳」（原本的比對明細／明細檔／匯入資料）', '銀行和信用卡帳戶也能校正餘額；貸款帳戶多了「貸款設定」按鈕']],
  ['4.14', '2026-12-16', ['新增 AI 自動對帳：匯入銀行／信用卡明細後，程式對不上的項目自動交給 AI 判斷原因（漏記、重複、金額不同、拆帳），一鍵套用建議（需更新 Code.gs）', '一筆明細可以對到好幾筆紀錄：例如房貸扣款 10,000 ＝ 本金 3,000（轉到貸款）＋ 利息 7,000，不會再重複補記', '「紀錄有、明細沒有」裡同金額同一天的會標「可能重複」，可直接刪除', '銀行明細有餘額時，顯示明細餘額和 App 同日餘額的差額']],
  ['4.13.4', '2026-12-16', ['修正：改了轉帳金額，轉入金額沒有跟著改（房貸本金改了餘額卻不變）', '貸款設定新增「本金基準日」；改了貸款條件，基準日之後已自動記的還款會依新設定重算']],
  ['4.13.3', '2026-12-16', ['台灣區的房貸卡片可以直接選「扣款帳戶」，台灣、日本的帳戶都能選', '改扣款帳戶時，之前已自動記的還款可以一起改到新帳戶']],
  ['4.13.2', '2026-12-13', ['一次選多張收據時，AI 辨識也改在背景進行：上方提示條顯示進度，辨識中可以繼續操作，完成後自動打開確認清單（忙別的時會跳「查看」提示）']],
  ['4.13.1', '2026-12-08', ['修正汽車頁面的車子圖片不見', '分析頁的柱狀圖改成支出分類（近 12 個月前 5 大分類＋其他），點分類名稱可以看明細']],
  ['4.13', '2026-12-08', ['日本區的記帳畫面（首頁、明細、記帳、收據、分析）改成日文，台灣區維持中文；試算表資料不變', '金額大數字拿掉句點，太長時自動縮小；金額改用等寬數字，上下對齊', '刪除紀錄後可以按「復原」；確認、輸入改用 App 內的對話框', 'AI 辨識改在背景進行，辨識中可以繼續操作；首頁快捷鍵的 AI 改成「轉帳」（AI 用右下角按鈕）', '記帳畫面的代購／日常開銷／出差收進「更多選項」', '提高小字對比、加大小按鈕的點擊範圍；離線時也保留標題字型', '明細很多時分批載入，捲動更順']],
  ['4.12', '2026-12-07', ['所有配色都改用 IKURA 介面（白底、窄體大標題、線條分隔）', '各配色只換主色和強調色：深青＋橘、森林＋琥珀橘、夜藍＋朱紅、玫瑰＋桃紅、琥珀＋金黃、石墨＋橘紅', '深色模式也依配色換底色']],
  ['4.11.2', '2026-12-07', ['設定 → AI 新增「測試地圖 Key」，直接顯示 Google 回應的原因和處理方式', '地圖 Key 會自動去掉手機複製時夾帶的看不見字元（需更新 Code.gs）']],
  ['4.11.1', '2026-12-07', ['查詢店家：地圖 Key 無效時自動改用 AI 搜尋，不會直接失敗（需更新 Code.gs）', '設定 → AI 可以清除地圖 Key']],
  ['4.11', '2026-12-07', ['新增「代購」：整筆或單一品項都可以設成代購，不算進日常開銷', '品項右邊點「代」就是代購；同一張收據有代購和自己用的，會自動拆成兩筆', '明細列表會標「代購」，搜尋「代購」可以找出全部（要同步到試算表需更新 Code.gs）']],
  ['4.10', '2026-12-05', ['分析頁（日本區）新增「ふるさと納税」：每年寄附金額對上限額、剩餘可捐金額', '每筆寄附可以勾 ワンストップ申請書、返禮品、受領證明；自治體超過 5 個會提醒改確定申告', '新增分類「ふるさと納税」，不算進日常開銷（上限額設定需更新 Code.gs 才會同步到其他裝置）']],
  ['4.9', '2026-12-04', ['新增「稍後確認」：AI 辨識完的收據、信用卡／銀行明細、IC 卡履歷，來不及確認可以先暫存', '暫存的會顯示在首頁上方「待確認 N 件」，點開可以逐筆確認或刪除', '辨識完直接關掉也不會不見，會自動留在待確認']],
  ['4.8', '2026-12-04', ['拍收據可以連拍：拍完按「再拍一張」繼續，最後一起辨識', '多張照片可選「每張各記一筆」或「同一張長收據」（合併成一筆，需更新 Code.gs）']],
  ['4.7.1', '2026-12-04', ['電腦橫向畫面：「記一筆」和「AI 辨識」合併成同一顆按鈕，左邊手動記帳、右邊紅色相機是 AI 辨識（快捷鍵 N／R 不變）']],
  ['4.7', '2026-12-04', ['股票賣出可以選「入帳帳戶」，存檔後自動記帳：本金不算收入，扣掉手續費和交易稅後的獲利算收入、賠錢算支出', '台股手續費（0.1425%，最低 20 元）和證交稅（股票 0.3%、ETF 0.1%）自動帶入，可以改', '已實現損益會扣掉手續費和交易稅（需更新 Code.gs）']],
  ['4.6.2', '2026-12-04', ['台股報價多一個來源（Yahoo）：證交所抓不到時改用它，0050、0056、00919 等 ETF 也有', '所有來源都失敗時保留上次的價格，不會變成空白（需更新 Code.gs）']],
  ['4.6.1', '2026-12-04', ['拿掉左上角的 IKURA 標誌', '明細點開改成收據的樣子：店名、日期、品項、合計，底下一樣可以直接改', '各區塊不再用外框，改用線條分隔；帳戶改成頂端一條粗線']],
  ['4.6', '2026-12-04', ['App 改名為「IKURAですか」，換上新圖示', '新的預設外觀「IKURA」：白底、深綠字、紅色重點，窄體大標題與大數字', '卡片改細框線、按鈕改膠囊形、分頁籤改紅色底線，AI 按鈕改紅色', '原本的深青配色移到 設定→外觀→深青，操作方式都沒變']],
  ['4.5.3', '2026-12-04', ['台幣的信用卡在日本刷：在日本區記帳時維持日幣，卡片的台幣餘額用帳單實際扣款或當天匯率換算']],
  ['4.5.2', '2026-12-04', ['PDF 帳單密碼可以記住多組（各家銀行不同），開檔時自動一個一個試；設定 → 其他 可以清除']],
  ['4.5.1', '2026-12-03', ['台新 Richart、國泰世華的信用卡電子帳單 PDF 直接匯入（不用 AI），有密碼的 PDF 會問一次密碼，可以選擇記在這台裝置']],
  ['4.5', '2026-12-03', ['頂部可以切換「日本／台灣」，兩邊的首頁、明細、分析完全分開，各用日圓／台幣', '台灣區顯示台灣的銀行、信用卡、貸款與淨值', '貸款：輸入剩餘本金、期數、利率、寬限期，自動算每月還款，扣款日自動記帳（本金＋利息）', '台灣卡（Richart 等）在日本刷的算日本支出；匯入台灣卡的 PDF／明細時會自動對上、不重複記，並補上實際扣的台幣', '帳戶可以指定屬於日本或台灣']],
  ['4.4', '2026-11-26', ['右下角按鈕依頁面改變：資產頁＝新增交易、汽車頁＝加油', '股票帳戶移到「設定 → 股票帳戶」', '目前持股、RSU 排程整合到新增交易裡（RSU 卡片也有「＋ 歸屬排程」）', '台股名稱固定用中文，不會被同帳戶的美股影響', '電腦版左側選單在小螢幕可以捲動，設定不會被切掉']],
  ['4.3', '2026-11-26', ['台股（含 0050、0056、00878 等 ETF）改用證交所報價，代號開頭的 0 不會再不見', '可以新增、改名、刪除股票帳戶', '個股可以刪除整檔；每筆持股旁邊有編輯圖示；同一檔重複輸入目前持股會問要不要更新', '電腦版詳情的文字不再貼邊']],
  ['4.2.1', '2026-11-26', ['「輸入目前持股」：直接填每檔現在幾股（平均成本選填），不用補過去的交易', 'RSU 歸屬排程每期股數可以不同（例：28,28,27）']],
  ['4.2', '2026-11-26', ['新增「資產」頁：台股、RSU、ESPP 持股，股價每天自動更新（Google 試算表 GOOGLEFINANCE），也可以手動按更新', '總資產可切換日圓／台幣／美金，個股用原本的幣別顯示', 'RSU 歸屬排程、未歸屬股數與估值；今年 RSU 歸屬所得與 ESPP 折扣利益（參考）', '資產走勢圖（每天記一筆總市值）']],
  ['4.1', '2026-11-26', ['AI 辨識改成獨立的浮動按鈕（長按＝手動記帳），dock 只放頁面', 'dock 順序跟左右滑動一致，可在「設定 → 外觀 → 頁面順序」自訂', 'モバイルSuica 履歷 PDF 直接匯入（不用 AI）', '出差可以「結案」，結案後在分析頁隱藏', '首頁卡片拿掉淨資產', '電腦／iPad 橫向：帳戶標籤會換行全部顯示、最近紀錄移到「本月花在哪」下面', '移除 Money Forward ME 匯入', '新增這個版本更新紀錄']],
  ['4.0.2', '2026-11-26', ['交通系 IC 卡 CSV（Kitaca、SAPICA、Suica…）直接匯入，不用 AI']],
  ['4.0.1', '2026-11-26', ['換頁順序改成 分析 ← 明細 ← 首頁 → 汽車', 'AI 辨識、加油按鈕跟著主題顏色']],
  ['4.0', '2026-11-25', ['CSV 明細匯入回到 AI 選單，匯入時可指定帳戶', '換頁跟著手指滑動更順，兩指輕點或連點標題列回首頁', '主題顏色、深淺色、液態玻璃與透明度', '分析頁分類支出可複選篩選', '出差改成一趟一趟記（例：四日市 11/11–11/13）']],
  ['3.9', '2026-11-20', ['dock 中間改成 AI 辨識，長按手動記帳', '複製單筆紀錄', '批次匯入前可編輯每一筆', '左右滑動換頁', '明細頁月曆', '汽車頁總覽跟首頁一樣高']],
  ['3.8', '', ['各帳戶匯出明細 CSV，可選期間']],
  ['3.7', '', ['收據依卡號末 4 碼、付款關鍵字自動對應付款帳戶']],
  ['3.6', '', ['首頁帳戶卡片可拖曳排序', '日本信用卡結帳日、扣款日、帳單金額與可用額度']],
  ['3.5', '', ['子分類下拉選單']],
  ['3.4', '', ['明細詳情直接在欄位上編輯，自動儲存']],
  ['3.3', '', ['台灣信用卡可切換顯示日幣／台幣']],
  ['3.2', '', ['品項小計自動加總', '税込／+10%／+8% 按鈕', '剪貼簿貼上、一次上傳多張收據']],
  ['3.1', '', ['搜尋', '極簡線條圖示']],
  ['3.0', '', ['帳戶明細篩選、分析下鑽', '信用卡結帳日與額度', '分期', 'Richart 台幣換算']],
];
function renderLog() {
  const el = $('#log-body'); if (!el) return;
  el.innerHTML = `<div class="form-group">${CHANGELOG.map(([v, d, xs], i) => `<div class="log-v"><h4>v${v}${i === 0 ? ' <span class="cur">目前版本</span>' : ''}${d ? `<small>${d}</small>` : ''}</h4><ul>${xs.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>`;
}
/** 更新後第一次打開：顯示這版的新功能 */
function whatsNew() {
  let seen = ''; try { seen = localStorage.getItem('kakeibo-seenVer') || ''; localStorage.setItem('kakeibo-seenVer', APP_VER); } catch (e) { return; }
  if (seen === APP_VER || (!seen && !S.conn.url)) return;
  const [v, , xs] = CHANGELOG[0];
  setTimeout(() => { if (document.querySelector('.sheet.on')) return;
    openSheet('detail', `已更新到 v${v}`, `<div class="form-group"><div class="log-v"><ul>${xs.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div><button class="btn" id="wn-ok">好</button><div class="hint" style="text-align:center;margin-top:10px">之前的版本紀錄在「設定 → 版本更新紀錄」</div>`);
    $('#wn-ok').onclick = () => closeSheet('detail'); }, 900);
}
/** 首頁「最近紀錄」：手機放在帳戶下面；iPad／電腦（雙欄）放在「本月花在哪」下面 */
function placeRecent() {
  const w = $('#recentWrap'); if (!w) return;
  const wide = matchMedia('(min-width: 700px)').matches;
  const dest = wide ? $('#pg-home .col-a') : $('#pg-home .col-b');
  if (w.parentNode !== dest) dest.appendChild(w);
}
/** 用滑鼠也能左右捲動橫向列表：滾輪轉成橫向、按住拖曳 */
function bindHScroll() {
  if (matchMedia('(pointer: coarse)').matches) return;
  document.addEventListener('wheel', e => {
    const el = e.target.closest && e.target.closest('.hscroll, .chips, .ai-grid, .tc-cats');
    if (!el || el.scrollWidth <= el.clientWidth + 2 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    el.scrollLeft += e.deltaY; e.preventDefault();
  }, { passive: false });
  let d = null;
  document.addEventListener('mousedown', e => {
    const el = e.target.closest && e.target.closest('.hscroll, .chips');
    if (!el || e.button !== 0 || el.scrollWidth <= el.clientWidth + 2) return;
    d = { el, x: e.clientX, sl: el.scrollLeft, moved: false };
  });
  document.addEventListener('mousemove', e => { if (!d) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 4) d.moved = true; d.el.scrollLeft = d.sl - dx; });
  document.addEventListener('mouseup', () => { if (d && d.moved) { const el = d.el; el.addEventListener('click', ev => { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true }); } d = null; });
}
