// IKURAですか — 畫面：版面（首頁、明細、分析）、搜尋、底部面板
// （由 app.js 拆分；檔案依 index.html 的順序載入，彼此共用全域函式）
'use strict';
// ---------- 版面 ----------
const TITLES = { home: '首頁', list: '明細', ana: '分析', rep: '報告', car: '汽車', inv: '資產' };
/** 右下角按鈕依頁面變功能：資產＝新增交易、汽車＝加油，其他＝AI 辨識 */
function updateFab() {
  const b = $('#aiFab'); if (!b) return;
  const m = S.page === 'inv' ? ['plus', '交易', '新增交易（長按：手動記帳）'] : S.page === 'car' ? ['fuel', '加油', '記加油（長按：手動記帳）'] : ['camera', 'AI', 'AI 辨識（長按：手動記帳）'];
  if (b.dataset.m === m[1]) return;
  b.dataset.m = m[1]; b.innerHTML = icon(m[0]) + `<small>${m[1]}</small>`; b.setAttribute('aria-label', m[2]);
}
function go(page) {
  S.page = page; updateFab();
  $$('.page').forEach(p => p.classList.toggle('active', p.id === 'pg-' + page));
  $$('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === page || (page === 'rep' && b.dataset.tab === 'ana' && b.closest('#tabbar'))));
  $('#hdrTitle').textContent = TITLES[page];
  window.scrollTo(0, 0);
  renderPage();
}
function renderPage() {
  // 跨期時跟隨本期，保留使用者手動選取的歷史月份。
  const current = cycleKey(today());
  if (S.lastCycle && S.listMonth === S.lastCycle) S.listMonth = current;
  S.lastCycle = current;
  const d = new Date();
  $('#hdrSub').textContent = `${d.getMonth() + 1}月${d.getDate()}日 星期${'日一二三四五六'[d.getDay()]}`;
  if (S.page === 'home' && !$('#accScroll.reorder')) renderHome();
  if (S.page === 'list') renderList();
  if (S.page === 'ana') renderAna();
  if (S.page === 'rep') renderRep();
  if (S.page === 'car') renderCar();
  if (S.page === 'inv') { renderInv(); if (Date.now() - (S.inv.fetched || 0) > 30 * 60 * 1000 && !S.invLoading) invLoad(); }
  if ($('#sh-drill').classList.contains('on')) renderDrill();
}
function renderSync() {
  const p = $('#syncPill'); const n = pendingCount();
  p.className = 'pill';
  if (!S.conn.url) { p.classList.add('warn'); p.innerHTML = icon('cloudOff') + '未連線'; }
  else if (!navigator.onLine) { p.classList.add('warn'); p.innerHTML = icon('cloudOff') + (n ? `離線・${n} 筆待同步` : '離線'); }
  else if (S.syncing) { p.classList.add('spin'); p.innerHTML = icon('refresh') + '同步中'; }
  else if (S.syncErr) { p.classList.add('warn'); p.innerHTML = icon('refresh') + (n ? `${n} 筆待同步` : '同步失敗'); }
  else if (n) { p.classList.add('warn'); p.innerHTML = icon('refresh') + `${n} 筆待同步`; }
  else { p.classList.add('ok'); p.innerHTML = '<span class="dot"></span>已同步'; }
}

function txRow(t) {
  const c = catInfo(t.type, t.category);
  const am = accMap();
  let title, sub;
  if (t.type === '振替') { title = `${t.account} → ${t.toAccount}`; sub = t.category + (t.note ? '・' + t.note : ''); }
  else {
    title = t.store || t.sub || t.category;
    sub = [t.store ? t.category + (t.sub ? '／' + t.sub : '') : (t.sub || ''), t.account, t.items && t.items.length ? t.items.length + ' 品項' : '', t.note].filter(Boolean).join('・');
  }
  const sign = t.type === '收入' ? '+' : t.type === '支出' ? '-' : '';
  const cls = t.type === '收入' ? 'inc' : '';
  const acc = am[t.account];
  const other = t.currency !== 'JPY' ? `<small>≈ ${yen(t._jpy != null ? t._jpy : t.jpy)}</small>` : Number(t.twd) > 0 && wantsTwd(acc) ? `<small class="twd">≈ ${money(t.twd, 'TWD')}</small>` : '';
  return `<button class="tx" data-id="${esc(t.id)}">
    <div class="ico" style="background:${hashTint(t.category)}">${c.icon}</div>
    <div class="mid"><b>${esc(title)}</b><small>${t._pending ? '<span class="badge pend">待同步</span> ' : ''}${t.trip ? `<span class="badge trip">${icon('plane', 'ii')}出差</span> ` : ''}${isProxy(t) ? '<span class="badge proxy">代購</span> ' : isExcluded(t) ? '<span class="badge excl">不計入</span> ' : ''}${t.group ? '<span class="badge">拆分</span> ' : ''}${instN(t) ? `<span class="badge inst">分${instN(t)}期</span> ` : ''}${esc(sub)}</small></div>
    <div class="amt num ${cls}">${sign}${money(t.original, t.currency)}${other}</div></button>`;
}
/** 點明細直接進入編輯 */
function openTx(id) {
  const t = S.txs.find(x => x.id === id); if (!t) return;
  S.selTx = id;
  closeSheet('detail');
  openEntry({ tx: t });
}
function bindTx(root) { $$('.tx[data-id]', root).forEach(b => b.onclick = () => openDetail(b.dataset.id)); }

// ----- 帳戶卡片排序（長按拖曳）-----
function accOrderIndex() {
  const o = S.prefs.accOrder || [];
  const base = S.meta.accounts.map(a => a.name);
  return n => { const i = o.indexOf(n); return i >= 0 ? i : 1000 + base.indexOf(n); };
}
async function saveAccOrder(visibleNames) {
  const ord = accOrderIndex();
  const full = S.meta.accounts.map(a => a.name).sort((x, y) => ord(x) - ord(y));
  // 只調整這個分頁裡的帳戶：把它們依新順序放回原本占的位置
  const slots = full.map((n, i) => visibleNames.includes(n) ? i : -1).filter(i => i >= 0);
  slots.forEach((pos, k) => { full[pos] = visibleNames[k]; });
  S.prefs.accOrder = full; await persist('prefs');
  const ops = await DB.all('ops');
  const old = ops.find(o => o.op === 'settings' && o.settings && o.settings.accOrder && !S.inflight.has(o.k));
  if (old) { old.settings.accOrder = full; await DB.put('ops', old); } else await DB.put('ops', { op: 'settings', settings: { accOrder: full } });
  await reload(); renderSync(); sync();
}
let accDragJustEnded = false;
function enableAccDrag() {
  const box = $('#accScroll');
  if (box._drag) return; box._drag = true;
  let st = null;   // { card, timer, sx, sy, gx, gy, on }
  const cards = () => $$('.acc-card[data-acc]', box);
  const place = (x, y) => {
    const c = st.card;
    c.style.transform = 'none';
    const r = c.getBoundingClientRect();
    c.style.transform = `translate(${x - st.gx - r.left}px, ${y - st.gy - r.top}px) scale(1.04)`;
  };
  const begin = () => {
    st.on = true;
    const r = st.card.getBoundingClientRect(); st.gx = st.sx - r.left; st.gy = st.sy - r.top;
    st.card.classList.add('dragging'); box.classList.add('reorder');
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {}
  };
  const move = (x, y) => {
    if (!st) return false;
    if (!st.on) { if (Math.hypot(x - st.sx, y - st.sy) > 8) { clearTimeout(st.timer); st = null; } return false; }
    const over = cards().find(c => { if (c === st.card) return false; const r = c.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
    if (over) {
      const r = over.getBoundingClientRect();
      const after = (x - r.left) > r.width / 2;
      const list = cards(); const from = list.indexOf(st.card), to = list.indexOf(over);
      if (after && to > from) over.after(st.card); else if (!after && to < from) over.before(st.card);
      else if (after) over.after(st.card); else over.before(st.card);
    }
    // 拖到邊緣時自動捲動（手機的橫向列表）
    const br = box.getBoundingClientRect();
    if (box.scrollWidth > box.clientWidth) { if (x < br.left + 30) box.scrollLeft -= 12; else if (x > br.right - 30) box.scrollLeft += 12; }
    place(x, y);
    return true;
  };
  const end = () => {
    if (!st) return;
    clearTimeout(st.timer);
    if (st.on) {
      st.card.classList.remove('dragging'); st.card.style.transform = ''; box.classList.remove('reorder');
      accDragJustEnded = true; setTimeout(() => { accDragJustEnded = false; }, 350);
      const names = cards().map(c => c.dataset.acc);
      if (names.join('|') !== st.before) { saveAccOrder(names); toast('✓ 已調整帳戶順序', 1500); }
    }
    st = null;
  };
  const start = (target, x, y, delay) => {
    const card = target.closest('.acc-card[data-acc]'); if (!card) return;
    st = { card, sx: x, sy: y, on: false, before: cards().map(c => c.dataset.acc).join('|') };
    st.timer = setTimeout(() => { if (st) begin(); }, delay);
  };
  // 觸控：長按 0.35 秒後開始拖曳；拖曳中阻止頁面捲動
  box.addEventListener('touchstart', e => { if (e.touches.length === 1) start(e.target, e.touches[0].clientX, e.touches[0].clientY, 350); }, { passive: true });
  box.addEventListener('touchmove', e => { if (st && st.on) e.preventDefault(); move(e.touches[0].clientX, e.touches[0].clientY); }, { passive: false });
  box.addEventListener('touchend', end); box.addEventListener('touchcancel', end);
  box.addEventListener('contextmenu', e => { if (e.target.closest('.acc-card[data-acc]')) e.preventDefault(); });
  // 滑鼠：按住 0.18 秒後拖曳
  box.addEventListener('mousedown', e => { if (e.button === 0) start(e.target, e.clientX, e.clientY, 180); });
  window.addEventListener('mousemove', e => { if (st && move(e.clientX, e.clientY)) e.preventDefault(); });
  window.addEventListener('mouseup', end);
}

// ----- 首頁 -----
function renderHome() {
  requestAnimationFrame(() => { const h = $('#pg-home .hero'); if (h && h.offsetHeight > 100) S.heroH = h.offsetHeight; });
  const ym = cycleKey(today());
  const cur = monthStats(ym);
  const cr = cycleRange(ym), pr = cycleRange(addMonths(ym, -1));
  const offset = Math.round((new Date(today() + 'T12:00:00') - new Date(cr.from + 'T12:00:00')) / 864e5);
  const pEnd = addDays(pr.from, offset);
  const prevSame = stats(pr.from, pEnd > pr.to ? pr.to : pEnd);
  const b = balances();
  renderTwHome(b);
  $('#h-month').innerHTML = `${REG() === 'tw' ? '台灣・' : ''}${Number(ym.slice(5))}月支出${monthStartDay() > 1 ? `<small style="opacity:.7;margin-left:6px">${fmtMD(cr.from)}–${fmtMD(cr.to)}</small>` : ''}`;
  const cmp = pctChip(cur.expense, prevSame.expense);
  $('#h-cmp').textContent = cmp ? '比上月同期 ' + cmp : '本月';
  $('#h-exp').innerHTML = `<small>${REG() === 'tw' ? 'NT$' : '¥'}</small>${Math.round(cur.expense).toLocaleString('ja-JP')}`;
  fitBig($('#h-exp'));
  $('#h-inc').textContent = rm(cur.income);
  $('#h-net').textContent = rm(cur.net);
  const sep = [cur.tripExp ? `出差 ${rm(cur.tripExp)}` : '', cur.exclExp ? `不計入 ${rm(cur.exclExp)}` : ''].filter(Boolean);
  $('#h-trip').innerHTML = sep.length ? '另計：' + sep.join('・') : '';
  $('#h-trip').classList.toggle('hidden', !sep.length);

  let banner = '';
  if (!S.conn.url) banner += `<button class="banner" id="bn-conn"><span class="em">${icon('link')}</span><span>尚未連線 Google 試算表，資料暫存在手機。點此設定</span></button>`;
  const nPend = S.drafts.length + (S.ext || []).length;
  if (nPend) banner += `<button class="banner" id="bn-draft"><span class="em">${icon('clock')}</span><span>待確認 ${nPend} 件，點此確認</span></button>`;
  if (S.photos) banner += `<div class="banner"><span class="em">${icon('cloudOff')}</span><span>${S.photos} 張收據等待連線後辨識</span></div>`;
  $('#draftBanner').innerHTML = banner;
  if ($('#bn-conn')) $('#bn-conn').onclick = () => openSettings();
  if ($('#bn-draft')) $('#bn-draft').onclick = openPending;

  const vis = new Set(visibleAccounts().filter(a => accRegion(a) === REG()).map(a => a.name));
  const shown = b.list.filter(a => vis.has(a.name));
  const tabs = ['全部'].concat(accountTypes().filter(t => shown.some(a => a.type === t)));
  if (!tabs.includes(S.accTab)) S.accTab = '全部';
  $('#accTabs').innerHTML = tabs.map(t => `<button class="chip ${t === S.accTab ? 'on' : ''}" data-at="${esc(t)}">${t === '全部' ? '全部' : typeIcon(t, 'ii') + ' ' + esc(t)}</button>`).join('');
  $$('#accTabs [data-at]').forEach(x => x.onclick = () => { S.accTab = x.dataset.at; renderHome(); });
  const ord = accOrderIndex();
  const inTab = shown.filter(a => S.accTab === '全部' || a.type === S.accTab).sort((x, y) => ord(x.name) - ord(y.name));
  const tabSum = inTab.reduce((s2, a) => s2 + accRegAmt(a), 0);
  const accCard = a => {
    const head = `<div class="t"><span>${typeIcon(a.type, 'ii')} ${esc(a.type)}</span>${dispCur(a) === 'TWD' && REG() !== 'tw' ? '<span class="badge twd">TWD</span>' : ''}</div><div class="n">${esc(a.name)}</div>`;
    const dc = dispCur(a), db = showsTwd(a) ? dispBalance(a) : a.balance;
    if (a.type === '信用卡' && (closeDayOf(a) || Number(a.limit))) {
      // 信用卡：顯示本期（結帳日區間）已使用，小字寫總額度與剩餘額度
      const c = cardInfo(a, db);
      if (c.jp) {
        // 日本信用卡：下一次繳款金額、本期已用、可用額度
        const d = c.due;
        return `<div class="acc-card" data-acc="${esc(a.name)}">${head}
        <div class="b num">${money(d ? d.used : 0, dc)}</div>
        <div class="s" style="white-space:nowrap">${d ? `${fmtMD(d.payDate)} 繳款${d.closed ? '' : '（結帳前）'}` : '目前沒有待繳'}</div>
        ${d && d.closed ? `<div class="lim num">本期已用 ${money(c.used, dc)}</div>` : ''}
        ${c.limit ? `<div class="lim num">可用 <span class="${c.left < 0 ? 'exp' : ''}">${money(c.left, dc)}</span>／${money(c.limit, dc)}</div>` : ''}</div>`;
      }
      return `<div class="acc-card" data-acc="${esc(a.name)}">${head}
        <div class="b num">${money(c.used, dc)}</div>
        <div class="s" style="white-space:nowrap">本期已用 ${fmtMD(c.from)}–${fmtMD(c.to)}</div>
        ${c.limit ? `<div class="lim num">總額度 ${money(c.limit, dc)}</div><div class="lim num">剩餘 <span class="${c.left < 0 ? 'exp' : ''}">${money(c.left, dc)}</span></div>` : ''}</div>`;
    }
    if (a.type === '貸款') {
      const ls = loanSummary(a.name);
      return `<div class="acc-card" data-acc="${esc(a.name)}">${head}
      <div class="b num" style="font-size:19px">${money(Math.round(-Math.min(0, db)), dc)}</div>
      <div class="s">${ls && ls.next ? `${fmtMD(ls.next.date)} 扣 ${money(ls.next.pay, dc)}` : '剩餘本金'}</div></div>`;
    }
    return `<div class="acc-card" data-acc="${esc(a.name)}">${head}
    <div class="b num ${db < 0 ? 'exp' : ''}">${money(db, dc)}</div>
    <div class="s">${a.type === '信用卡' ? (a.balance < 0 ? '未繳金額' : '無未繳') : a.currency === 'TWD' ? '≈ ' + yen(a.jpy) : '&nbsp;'}</div></div>`;
  };
  $('#accScroll').innerHTML = (S.accTab !== '全部' ? `<div class="acc-card tot"><div class="t">${esc(S.accTab)} 合計</div><div class="n">${inTab.length} 個帳戶</div><div class="b num ${tabSum < 0 ? 'exp' : ''}">${rm(tabSum)}</div><div class="s">&nbsp;</div></div>` : '') + inTab.map(accCard).join('') +
    `<button class="acc-card" id="accAddCard" style="border:2px dashed var(--line-2);box-shadow:none;background:none;text-align:center;color:var(--ink-2)"><div style="font-size:26px">＋</div><div style="font-size:13px;font-weight:650">新增帳戶</div></button>`;
  $('#accAddCard').onclick = () => openAccountEditor(S.accTab !== '全部' ? S.accTab : '');
  $$('#accScroll [data-acc]').forEach(c => c.onclick = () => { if (accDragJustEnded) return; openAccount(c.dataset.acc); });
  enableAccDrag();

  renderBudgetCard(ym);
  const top = Object.entries(cur.byCat).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const mx = Math.max(1, ...top.map(x => x[1]));
  $('#h-cats').innerHTML = top.length ? top.map(([k, v]) => `<div class="cbar drill" data-dc="${esc(k)}"><div class="ico" style="background:${hashTint(k)}">${catInfo('支出', k).icon}</div>
    <div><div class="nm"><span>${esc(k)}</span><small>${Math.round(v / cur.expense * 100)}%</small></div><div class="track"><div class="fill" style="width:${v / mx * 100}%"></div></div></div>
    <div class="v num">${rm(v)}</div><span class="chev">›</span></div>`).join('') : '<div class="empty" style="padding:12px">本月尚無支出</div>';
  $$('#h-cats [data-dc]').forEach(x => x.onclick = () => openDrill({ ym, cat: x.dataset.dc }));
  const rec = RT().slice(0, 6);
  $('#recent').innerHTML = rec.length ? `<div class="tx-group">${rec.map(txRow).join('')}</div>`
    : `<div class="card empty"><span class="em">${icon('pencil')}</span>還沒有紀錄，從「拍收據」或「＋」開始吧</div>`;
  bindTx($('#recent'));
}

// ----- 明細 -----
// ---------- 搜尋 ----------
const norm = x => String(x == null ? '' : x).normalize('NFKC').toLowerCase();
/** 搜尋：空白分隔的每個關鍵字都要符合；純數字會比對金額（也比對文字，例如電話） */
function txMatcher(q) {
  const toks = norm(q).split(/\s+/).filter(Boolean);
  if (!toks.length) return null;
  return t => {
    const hay = norm([t.store, management.rule(t.store)?.brand, t.note, t.category, t.sub, t.account, t.toAccount, t.storeAddress, t.storePhone, t.date, t.type, t.trip ? '出差' : '', isProxy(t) ? '代購' : '', instN(t) ? '分期' : '',
      (t.items || []).map(i => [i.name, i.name_zh, i.nameZh, i.category].join(' ')).join(' ')].join(' '));
    return toks.every(k => {
      const num = k.replace(/^[¥￥]|^nt\$|,/g, '');
      if (/^\d+(\.\d+)?$/.test(num)) {
        const v = Number(num);
        if ([t.jpy, t.original, t.toAmount, t.twd].some(a => Number(a) === v)) return true;
        return hay.includes(num) && num.length >= 3;
      }
      return hay.includes(k);
    });
  };
}
const hlText = (txt, q) => {
  const toks = norm(q).split(/\s+/).filter(k => k && !/^[¥￥]?[\d,.]+$/.test(k));
  let h = esc(txt);
  toks.forEach(k => { const e = esc(k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); h = h.replace(new RegExp(`(${e})`, 'ig'), '<mark class="hl">$1</mark>'); });
  return h;
};
let searchT;
function onSearchInput() {
  S.listQ = $('#l-q').value.trim();
  $('#l-qx').classList.toggle('hidden', !$('#l-q').value);
  clearTimeout(searchT); searchT = setTimeout(renderList, 120);
}
function focusSearch() { go('list'); setTimeout(() => { $('#l-q').focus(); $('#l-q').select(); }, 60); }

function renderList() {
  S.listView = S.listView || S.prefs.listView || 'list';
  const ym = S.listMonth;
  const q = S.listQ || '';
  const match = txMatcher(q);
  $('#l-month').innerHTML = cycleLabelHtml(ym);
  $('#l-top').classList.toggle('hidden', !!match);
  $$('#l-view [data-lv]').forEach(b => b.classList.toggle('on', b.dataset.lv === (S.listView || 'list')));
  if ($('#l-q').value.trim() !== q) $('#l-q').value = q;
  $('#l-qx').classList.toggle('hidden', !q);
  const accSel = $('#l-acc');
  accSel.innerHTML = '<option value="">所有帳戶</option>' + S.meta.accounts.filter(a => accRegion(a) === REG()).map(a => `<option ${a.name === S.listAcc ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
  // 有搜尋字時搜尋全部期間
  let txs = match ? RT().filter(match) : RT().filter(t => inCycle(t, ym));
  if (S.listAcc) txs = txs.filter(t => t.account === S.listAcc || t.toAccount === S.listAcc);
  const st = { inc: 0, out: 0, trip: 0 };
  st.excl = 0;
  txs.forEach(t => { if (t.trip && t.type !== '振替') { if (t.type === '支出') st.trip += t.jpy; return; } if (isExcluded(t)) { if (t.type === '支出') st.excl += t.jpy; return; } if (t.type === '收入') st.inc += t.jpy; if (t.type === '支出') st.out += t.jpy; });
  const notes = [st.trip ? `出差 ${rm(st.trip)}` : '', st.excl ? `不計入日常 ${rm(st.excl)}` : ''].filter(Boolean);
  $('#l-tripNote').textContent = notes.length ? notes.join('、') + ' 另計，不含在上面的支出' : '';
  $('#l-tripNote').classList.toggle('hidden', !notes.length);
  $('#l-in').textContent = rm(st.inc); $('#l-out').textContent = rm(st.out);
  $('#l-net').textContent = rm(st.inc - st.out);
  if (S.listFilter === '出差') txs = txs.filter(t => t.trip);
  else if (S.listFilter === '不計入') txs = txs.filter(isExcluded);
  else if (S.listFilter !== '全部') txs = txs.filter(t => t.type === S.listFilter);
  const featHtml = match ? (ids => ids.length ? `<div class="search-feats"><div class="set-qh">功能</div><div class="feat-list">${ids.map(featureBtn).join('')}</div></div>` : '')(findFeatures(q)) : '';
  if (!txs.length) { renderCal(match ? null : ym); $('#l-list').innerHTML = match ? featHtml + `<div class="card empty"><span class="em">${icon('search')}</span>找不到符合「${esc(q)}」的紀錄<br><small class="faint">可以搜尋店家、品項、備註、分類、帳戶或金額</small></div>` : `<div class="card empty"><span class="em">${icon('inbox')}</span>這個月沒有紀錄</div>`; $('#l-pane').innerHTML = `<div class="empty"><span class="em">${icon('receipt')}</span>選擇一筆紀錄查看詳情</div>`; bindFeatures($('#l-list')); return; }
  const groups = {};
  const shown = match ? txs.slice().sort((a, b) => b.date.localeCompare(a.date)) : txs;
  shown.forEach(t => (groups[t.date] = groups[t.date] || []).push(t));
  const note = featHtml + (match ? `<div class="search-note">找到 ${txs.length} 筆（全部期間）・支出合計 ${rm(txs.filter(t => t.type === '支出').reduce((a, t) => a + t.jpy, 0))}</div>` : '');
  const dayHtml = d => {
    const day = new Date(d + 'T12:00:00');
    const out = groups[d].filter(t => t.type === '支出' && isDaily(t)).reduce((s, t) => s + t.jpy, 0);
    return `<div class="tx-group" data-day="${d}"><div class="tx-day"><span>${match ? d.slice(0, 4) + '/' : ''}${Number(d.slice(5, 7))}/${Number(d.slice(8))}（${'日一二三四五六'[day.getDay()]}）</span><span class="num">${out ? '支出 ' + rm(out) : ''}</span></div>${groups[d].map(txRow).join('')}</div>`;
  };
  // 分批畫：先畫前 40 天，捲到底再接著畫，紀錄很多時也不會卡
  const days = Object.keys(groups).sort().reverse(), CHUNK = 40;
  let drawn = Math.min(CHUNK, days.length);
  const hl = root => { if (match) $$('.tx .mid', root).forEach(m => { const b = $('b', m), sm = $('small', m); if (b && !b.querySelector('mark')) b.innerHTML = hlText(b.textContent, q); if (sm && !sm.querySelector('.badge, mark')) sm.innerHTML = hlText(sm.textContent, q); }); };
  if (S.listIO) { S.listIO.disconnect(); S.listIO = null; }
  $('#l-list').innerHTML = note + days.slice(0, drawn).map(dayHtml).join('') + (drawn < days.length ? '<div class="list-more" id="l-more">載入更多…</div>' : '');
  if (drawn < days.length && 'IntersectionObserver' in window) {
    S.listIO = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return;
      const more = $('#l-more'); if (!more) return;
      const next = days.slice(drawn, drawn + CHUNK); drawn += next.length;
      const box = document.createElement('div'); box.innerHTML = next.map(dayHtml).join('');
      const nodes = [...box.children]; nodes.forEach(n => more.before(n));
      nodes.forEach(n => { bindTx(n); hl(n); });
      if (drawn >= days.length) { S.listIO.disconnect(); S.listIO = null; more.remove(); }
    }, { rootMargin: '600px 0px' });
    S.listIO.observe($('#l-more'));
  }
  renderCal(match ? null : ym);
  hl($('#l-list'));
  bindFeatures($('#l-list'));
  bindTx($('#l-list'));
  if (isWide()) {
    if (S.selTx && txs.some(t => t.id === S.selTx)) { if (!S.keepPane && !$('#l-pane').contains(document.activeElement)) openDetail(S.selTx); else $$('#l-list .tx').forEach(b => b.classList.toggle('sel', b.dataset.id === S.selTx)); }
    else { S.selTx = null; $('#l-pane').innerHTML = `<div class="empty"><span class="em">${icon('receipt')}</span>選擇一筆紀錄查看詳情</div>`; }
  }
}

// ----- 明細頁月曆：每天的支出，點日期跳到那天 -----
function renderCal(ym) {
  const box = $('#l-cal');
  const on = !!ym && S.listView === 'cal';
  box.classList.toggle('hidden', !on);
  if (!on) return;
  const r = cycleRange(ym), now = today();
  const spend = {}, has = {};
  RT().forEach(t => {
    if (t.date < r.from || t.date > r.to) return;
    if (S.listAcc && t.account !== S.listAcc && t.toAccount !== S.listAcc) return;
    has[t.date] = 1;
    if (t.type === '支出' && isDaily(t)) spend[t.date] = (spend[t.date] || 0) + t.jpy;
  });
  const fmtK = v => v >= 100000 ? Math.round(v / 1000) + 'k' : v >= 10000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v).toLocaleString();
  const start = new Date(r.from + 'T12:00:00');
  let d = addDays(r.from, -start.getDay());           // 從那週的星期日開始
  const cells = [];
  while (d <= r.to || cells.length % 7) {
    const inR = d >= r.from && d <= r.to, w = new Date(d + 'T12:00:00').getDay();
    const cls = ['cal-d', w === 0 ? 'sun' : w === 6 ? 'sat' : '', !inR ? 'out' : '', d === now ? 'today' : '', d === S.calSel ? 'sel' : '', inR && !has[d] ? 'none' : '', d.slice(8) === '01' && r.from.slice(8) !== '01' ? 'mon1' : ''].filter(Boolean).join(' ');
    cells.push(`<button class="${cls}" data-cd="${d}" data-mo="/${Number(d.slice(5, 7))}" ${inR ? '' : 'tabindex="-1" aria-hidden="true"'}><span class="n">${Number(d.slice(8))}</span><span class="m">${spend[d] ? fmtK(spend[d]) : ''}</span></button>`);
    d = addDays(d, 1);
    if (cells.length > 42) break;
  }
  box.innerHTML = `<div class="cal-h">${'日一二三四五六'.split('').map((x, i) => `<span class="${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${x}</span>`).join('')}</div><div class="cal-grid">${cells.join('')}</div>`;
  $$('[data-cd]', box).forEach(b => b.onclick = () => jumpToDay(b.dataset.cd));
}
function jumpToDay(d) {
  S.calSel = d;
  $$('#l-cal [data-cd]').forEach(b => b.classList.toggle('sel', b.dataset.cd === d));
  const g = $(`#l-list [data-day="${d}"]`);
  if (!g) return toast(`${fmtMD(d)} 沒有紀錄`, 1500);
  const y = g.getBoundingClientRect().top + window.scrollY - 70;
  window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  const sc = g.closest('.list-main'); if (isWide() && sc && sc.scrollHeight > sc.clientHeight) sc.scrollTo({ top: g.offsetTop - sc.offsetTop - 8, behavior: 'smooth' });
  g.classList.remove('flash'); void g.offsetWidth; g.classList.add('flash'); setTimeout(() => g.classList.remove('flash'), 1400);
}

// ----- 圖表（SVG，離線可用）-----
const cssv = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function niceMax(v) { if (v <= 0) return 1000; const p = 10 ** Math.floor(Math.log10(v)); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }
function rtop(x, y, w, h, r) {
  if (h <= 0) return '';
  r = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
function chartFrame(el, H, max, min) {
  min = min || 0;
  const W = Math.max(280, el.clientWidth || 320);
  const padL = 34, padB = 22, padT = 8, ih = H - padB - padT;
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const y = padT + ih - ih * i / 4;
    const v = min + (max - min) * i / 4;
    g += `<line class="grid" x1="${padL}" x2="${W}" y1="${y}" y2="${y}"/><text class="axis" x="${padL - 6}" y="${y + 3.5}" text-anchor="end">${max - min < 50 ? (Math.round(v * 10) / 10) : compact(v)}</text>`;
  }
  return { W, padL, padB, padT, ih, g, y: v => padT + ih - ih * (v - min) / (max - min) };
}
function attachTip(el, n, fx, html, onIdx) {
  let tip = $('.tip', el);
  if (!tip) { tip = document.createElement('div'); tip.className = 'tip hidden'; el.appendChild(tip); }
  const svg = $('svg', el);
  const show = e => {
    const r = svg.getBoundingClientRect();
    const x = (e.clientX - r.left) * (svg.viewBox.baseVal.width / r.width);
    const i = fx(x);
    if (i < 0 || i >= n) return hide();
    const h = html(i);
    if (!h) return hide();
    tip.innerHTML = h; tip.classList.remove('hidden');
    const px = Math.min(Math.max(e.clientX - r.left, 70), r.width - 70);
    tip.style.left = px + 'px'; tip.style.top = '0px';
    onIdx && onIdx(i);
  };
  const hide = () => { tip.classList.add('hidden'); onIdx && onIdx(-1); };
  svg.onpointermove = show; svg.onpointerdown = show; svg.onpointerleave = hide;
}
function barChart(el, opt) {
  const H = opt.height || 190;
  const n = opt.labels.length;
  const sums = opt.labels.map((_, i) => opt.series.reduce((s, x) => s + (x.values[i] || 0), 0));
  const max = niceMax(opt.stacked ? Math.max(...sums) : Math.max(...opt.series.flatMap(s => s.values)));
  const f = chartFrame(el, H, max);
  const gw = (f.W - f.padL) / n;
  let bars = '', hits = '', labels = '';
  for (let i = 0; i < n; i++) {
    const x0 = f.padL + gw * i;
    hits += `<rect class="hl hidden" data-hl="${i}" x="${x0 + 1}" y="${f.padT}" width="${gw - 2}" height="${f.ih}" rx="6"/>`;
    if (opt.stacked) {
      const bw = Math.min(16, gw * .55), bx = x0 + (gw - bw) / 2;
      let base = f.y(0);
      const vis = opt.series.map((s, k) => [s, k]).filter(([s]) => (s.values[i] || 0) > 0);
      vis.forEach(([s], j) => {
        const h = f.y(0) - f.y(s.values[i]);
        const top = j === vis.length - 1;
        const gap = j > 0 ? 2 : 0;
        const y = base - h;
        bars += top ? `<path d="${rtop(bx, y, bw, h - gap, 4)}" fill="${s.color}"/>` : `<rect x="${bx}" y="${y}" width="${bw}" height="${Math.max(0, h - gap)}" fill="${s.color}"/>`;
        base = y;
      });
    } else {
      const k = opt.series.length, bw = Math.min(10, gw * .3), gap = 2;
      const total = k * bw + (k - 1) * gap, bx = x0 + (gw - total) / 2;
      opt.series.forEach((s, j) => {
        const v = s.values[i] || 0; const h = f.y(0) - f.y(v);
        bars += `<path d="${rtop(bx + j * (bw + gap), f.y(v), bw, h, 4)}" fill="${s.color}"/>`;
      });
    }
    if (n <= 12 || i % 2 === 0) labels += `<text class="axis" x="${x0 + gw / 2}" y="${H - 6}" text-anchor="middle">${opt.labels[i]}</text>`;
  }
  el.innerHTML = `<svg viewBox="0 0 ${f.W} ${H}" height="${H}">${f.g}${hits}${bars}${labels}<line x1="${f.padL}" x2="${f.W}" y1="${f.y(0)}" y2="${f.y(0)}" stroke="${cssv('--line-2')}"/></svg>`;
  attachTip(el, n, x => Math.floor((x - f.padL) / gw), i => {
    const rows = opt.series.map(s => `<div><i style="background:${s.color}"></i>${s.name}　<b>${rm(s.values[i] || 0)}</b></div>`).join('');
    return `<div style="opacity:.7">${opt.full ? opt.full[i] : opt.labels[i]}</div>${rows}${opt.footer ? opt.footer(i) : ''}`;
  }, i => $$('[data-hl]', el).forEach(r => r.classList.toggle('hidden', Number(r.dataset.hl) !== i)));
}
function lineChart(el, opt) {
  const H = opt.height || 180;
  const n = opt.labels.length;
  const vals = opt.series.flatMap(s => s.values.filter(v => v != null));
  let max = niceMax(Math.max(1, ...vals)), min = 0;
  if (opt.fit && vals.length) {
    const lo = Math.min(...vals), hi = Math.max(...vals), span = Math.max(hi - lo, hi * 0.08, 1);
    const step = niceMax(span / 3) / (niceMax(span / 3) / (span / 3) > 4 ? 1 : 1);
    min = Math.max(0, Math.floor((lo - span * 0.25) / step) * step); max = Math.ceil((hi + span * 0.25) / step) * step;
    if (max === min) max = min + step;
  }
  const f = chartFrame(el, H, max, min);
  const step = (f.W - f.padL - 8) / Math.max(1, n - 1);
  const X = i => f.padL + 4 + step * i;
  let paths = '', labels = '';
  opt.series.forEach(s => {
    let d = '', on = false;
    s.values.forEach((v, i) => { if (v == null) { on = false; return; } d += (on ? 'L' : 'M') + X(i).toFixed(1) + ',' + f.y(v).toFixed(1); on = true; });
    paths += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" ${s.dash ? 'stroke-dasharray="4 4"' : ''}/>`;
    if (s.dots) s.values.forEach((v, i) => { if (v != null) paths += `<circle cx="${X(i)}" cy="${f.y(v)}" r="3.5" fill="${s.color}" stroke="${cssv('--surface')}" stroke-width="1.5"/>`; });
    if (s.endDot) {
      const li = s.values.map((v, i) => v == null ? -1 : i).filter(i => i >= 0).pop();
      if (li != null && li >= 0) paths += `<circle cx="${X(li)}" cy="${f.y(s.values[li])}" r="4.5" fill="${s.color}" stroke="${cssv('--surface')}" stroke-width="2"/>`;
    }
  });
  (opt.ticks || [0, 7, 14, 21, 28]).forEach(i => { if (i < n) labels += `<text class="axis" x="${X(i)}" y="${H - 6}" text-anchor="middle">${opt.labels[i]}</text>`; });
  el.innerHTML = `<svg viewBox="0 0 ${f.W} ${H}" height="${H}">${f.g}${paths}<g class="xh"></g>${labels}</svg>`;
  const xh = $('.xh', el);
  attachTip(el, n, x => Math.round((x - f.padL - 4) / step), i => {
    const rows = opt.series.filter(s => s.values[i] != null).map(s => `<div><i style="background:${s.color}"></i>${s.name}　<b>${(opt.fmt || yen)(s.values[i])}</b></div>`).join('');
    return rows ? `<div style="opacity:.7">${opt.labels[i]} 日</div>${rows}` : '';
  }, i => {
    if (i < 0) { xh.innerHTML = ''; return; }
    xh.innerHTML = `<line x1="${X(i)}" x2="${X(i)}" y1="${f.padT}" y2="${f.y(0)}" stroke="${cssv('--ink-3')}" stroke-width="1"/>` +
      opt.series.filter(s => s.values[i] != null).map(s => `<circle cx="${X(i)}" cy="${f.y(s.values[i])}" r="4.5" fill="${s.color}" stroke="${cssv('--surface')}" stroke-width="2"/>`).join('');
  });
}

// ----- 分析 -----
function renderAna() {
  $$('#a-seg button').forEach(b => b.classList.toggle('on', b.dataset.a === S.anaMode));
  if (S.anaMode === 'furu' && REG() === 'tw') S.anaMode = 'daily';
  $$('#a-seg button').forEach(b => b.classList.toggle('on', b.dataset.a === S.anaMode));
  $('#a-trips').classList.toggle('hidden', S.anaMode !== 'trip');
  $('#a-furu').classList.toggle('hidden', S.anaMode !== 'furu');
  $('#a-daily').classList.toggle('hidden', S.anaMode === 'trip' || S.anaMode === 'furu');
  if (S.anaMode === 'trip') return renderTrips();
  if (S.anaMode === 'furu') return renderFuru();
  const ym = S.anaMonth;
  $('#a-month').innerHTML = cycleLabelHtml(ym);
  const C = { inc: cssv('--income'), exp: cssv('--expense'), vio: cssv('--violet'), ink3: cssv('--ink-3') };
  const months = []; for (let i = 11; i >= 0; i--) months.push(addMonths(ym, -i));
  const ms = months.map(monthStats);
  const am = accMap();
  barChart($('#ch-month'), {
    labels: months.map(m => Number(m.slice(5)) + '月'), full: months.map(monthLabel),
    series: [{ name: '收入', color: C.inc, values: ms.map(s => s.income) }, { name: '支出', color: C.exp, values: ms.map(s => s.expense) }],
    footer: i => `<div style="margin-top:3px;border-top:1px solid rgba(127,127,127,.4);padding-top:3px">結餘　<b>${rm(ms[i].net)}</b></div>`,
  });

  // 累積支出
  const cur = ms[11], prevYm = addMonths(ym, -1);
  const c0 = cycleRange(ym).from;
  const days = Array.from({ length: 31 }, (_, i) => Number(addDays(c0, i).slice(8)));
  const cum = (m, s) => { let a = 0; const r = cycleRange(m); return days.map((_, i) => { const k = addDays(r.from, i); if (k > r.to) return null; a += s.daily[k] || 0; return k > today() ? null : a; }); };
  lineChart($('#ch-cum'), { labels: days, series: [
    { name: '上月', color: C.ink3, dash: true, values: cum(prevYm, ms[10]) },
    { name: '本月', color: C.exp, values: cum(ym, cur), endDot: true },
  ] });

  // 支出分類：近 12 個月。預設前 5 大＋其他；可自選分類（最多 6 個，記在這台裝置）
  const tot = {};
  ms.forEach(m => Object.entries(m.byCat || {}).forEach(([k, v]) => { tot[k] = (tot[k] || 0) + v; }));
  const allCats = Object.entries(tot).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  let pick = []; try { pick = JSON.parse(localStorage.getItem('kakeibo-anaCats-' + REG()) || '[]'); } catch (e) {}
  pick = pick.filter(k => allCats.includes(k));
  const custom = pick.length > 0;
  const top = custom ? pick : allCats.slice(0, 5);
  const PAL = [C.exp, C.inc, C.vio, '#d98a1c', '#2b8a9e', '#8a6d3b'];
  const cs = top.map((k, i) => ({ name: k, color: PAL[i % PAL.length], values: ms.map(m => (m.byCat || {})[k] || 0) }));
  if (!custom) {
    const rest = ms.map(m => Object.entries(m.byCat || {}).reduce((a, [k, v]) => a + (top.includes(k) ? 0 : v), 0));
    const oth = cs.find(x => x.name === '其他');
    if (oth) { oth.values = oth.values.map((v, i) => v + rest[i]); oth.color = C.ink3; }
    else if (rest.some(v => v > 0)) cs.push({ name: '其他', color: C.ink3, values: rest });
  }
  $('#a-catPick').innerHTML = allCats.length ? `<button class="chip ${custom ? '' : 'on'}" data-cp="">前 5 大</button>` + allCats.map(k => `<button class="chip ${pick.includes(k) ? 'on' : ''}" data-cp="${esc(k)}">${esc(k)}</button>`).join('') : '';
  $$('#a-catPick [data-cp]').forEach(b => b.onclick = () => {
    const k = b.dataset.cp; let p = k ? pick.slice() : [];
    if (k) { if (p.includes(k)) p = p.filter(x => x !== k); else { if (p.length >= 6) return toast('最多選 6 個分類'); p.push(k); } }
    try { localStorage.setItem('kakeibo-anaCats-' + REG(), JSON.stringify(p)); } catch (e) {}
    const sx = $('#a-catPick').scrollLeft; renderAna(); $('#a-catPick').scrollLeft = sx;
  });
  $('#a-catLeg').innerHTML = cs.length ? cs.map(x => `<span class="drill" data-dc="${esc(x.name === '其他' && !top.includes('其他') ? '' : x.name)}"><i style="background:${x.color}"></i>${esc(x.name)}</span>`).join('') : '';
  if (cs.length) barChart($('#ch-pay'), { labels: months.map(m => Number(m.slice(5)) + '月'), full: months.map(monthLabel), stacked: true, height: 170, series: cs });
  else $('#ch-pay').innerHTML = '<div class="empty" style="padding:12px">還沒有支出紀錄</div>';

  // 台幣
  $('#a-twdCard').classList.toggle('hidden', !cur.twd);
  if (cur.twd) $('#a-twd').innerHTML = `<div class="stat-row"><span>台幣消費</span><b class="num">${money(cur.twd, 'TWD')}</b></div><div class="stat-row"><span>換算日圓</span><b class="num">${rm(cur.twdJpy)}</b></div><div class="stat-row"><span>佔本月支出</span><b class="num">${Math.round(cur.twdJpy / cur.expense * 100)}%</b></div>`;

  // 分類
  const prev = ms[10];
  const all = Object.entries(cur.byCat).sort((a, b) => b[1] - a[1]);
  // 篩選：只看選取的分類（記在這台裝置）
  const fsel = (S.prefs.anaCats || []).filter(k => k);
  const list = fsel.length ? all.filter(([k]) => fsel.includes(k)) : all;
  const names = [...new Set(all.map(x => x[0]).concat(fsel))];
  $('#a-catF').innerHTML = `<button class="chip ${fsel.length ? '' : 'on'}" data-cf="">全部</button>` + names.map(k => `<button class="chip ${fsel.includes(k) ? 'on' : ''}" data-cf="${esc(k)}">${catInfo('支出', k).icon.replace('class="i"', 'class="i ii"')} ${esc(k)}</button>`).join('');
  $$('#a-catF [data-cf]').forEach(b => b.onclick = () => {
    const k = b.dataset.cf; let f = (S.prefs.anaCats || []).slice();
    if (!k) f = []; else f = f.includes(k) ? f.filter(x => x !== k) : f.concat(k);
    S.prefs.anaCats = f; persist('prefs'); renderAna();
  });
  const fsum = list.reduce((a, x) => a + x[1], 0);
  $('#a-catSum').classList.toggle('hidden', !fsel.length);
  if (fsel.length) $('#a-catSum').innerHTML = `已選 ${fsel.length} 個分類：<b class="num">${rm(fsum)}</b>・佔本月支出 ${cur.expense ? Math.round(fsum / cur.expense * 100) : 0}%${prev.byCat ? `・上月 ${rm(fsel.reduce((a, k) => a + (prev.byCat[k] || 0), 0))}` : ''}`;
  const mx = Math.max(1, ...list.map(x => x[1]));
  $('#a-cats').innerHTML = list.length ? list.map(([k, v]) => {
    const c = catInfo('支出', k); const ch = pctChip(v, prev.byCat[k]);
    return `<div class="cbar drill" data-dc="${esc(k)}"><div class="ico" style="background:${hashTint(k)}">${c.icon}</div>
      <div><div class="nm"><span>${esc(k)}</span><small>${Math.round(v / cur.expense * 100)}%</small></div><div class="track"><div class="fill" style="width:${v / mx * 100}%"></div></div></div>
      <div class="v num">${rm(v)}${ch ? `<small class="${ch[0] === '▲' ? 'exp' : 'inc'}">${ch}</small>` : ''}</div><span class="chev">›</span></div>`;
  }).join('') : `<div class="empty" style="padding:12px">${fsel.length ? '選取的分類本月沒有支出' : '本月尚無支出'}</div>`;
  $$('#a-catLeg [data-dc]').forEach(x => { if (x.dataset.dc) x.onclick = () => openDrill({ ym, cat: x.dataset.dc }); });
  $$('#a-cats [data-dc]').forEach(x => x.onclick = () => openDrill({ ym, cat: x.dataset.dc }));

  const stores = Object.entries(cur.byStore).sort((a, b) => b[1].total - a[1].total).slice(0, 6);
  $('#a-stores').innerHTML = stores.length ? stores.map(([k, v]) => `<div class="stat-row drill" data-ds="${esc(k)}"><span>${esc(k)} <span class="faint">${v.n} 次</span></span><b class="num">${rm(v.total)}</b></div>`).join('')
    : '<div class="empty" style="padding:12px">還沒有店家紀錄</div>';
  $$('#a-stores [data-ds]').forEach(x => x.onclick = () => openDrill({ ym, store: x.dataset.ds }));
}

// ----- 報告 -----
function period(type, ref) {
  if (type === 'week') {
    const dow = (new Date(ref + 'T12:00:00').getDay() + 6) % 7;
    const from = addDays(ref, -dow);
    return { from, to: addDays(from, 6), prevFrom: addDays(from, -7), prevTo: addDays(from, -1) };
  }
  const ym = cycleKey(ref), c = cycleRange(ym), p = cycleRange(addMonths(ym, -1));
  return { from: c.from, to: c.to, prevFrom: p.from, prevTo: p.to };
}
function adviceHtml(text) {
  return esc(text).split('\n').map(l => {
    l = l.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    const m = l.match(/^\s*#*\s*(【[^】]+】)\s*(.*)$/);
    if (m) return `<div class="h">${m[1]}</div>` + (m[2] ? `<div>${m[2]}</div>` : '');
    return l.trim() ? `<div>${l}</div>` : '';
  }).join('');
}
function renderRep() {
  const p = period(S.rType, S.rRef);
  $('#r-period').textContent = S.rType === 'week' ? `${p.from.slice(5).replace('-', '/')} – ${p.to.slice(5).replace('-', '/')}` : monthLabel(cycleKey(p.from)) + (monthStartDay() > 1 ? `（${fmtMD(p.from)}–${fmtMD(p.to)}）` : '');
  const c = stats(p.from, p.to), v = stats(p.prevFrom, p.prevTo);
  const top = Object.entries(c.byCat).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const ch = pctChip(c.expense, v.expense);
  $('#r-local').innerHTML = `<div class="sum3">
      <div><small>收入</small><b class="num inc">${yen(c.income)}</b></div>
      <div><small>支出</small><b class="num exp">${yen(c.expense)}</b>${ch ? `<small class="faint">${ch}</small>` : ''}</div>
      <div><small>結餘</small><b class="num">${yen(c.net)}</b></div></div>
    ${top.length ? `<div class="rep-h">支出前三名：${top.map(([k, x]) => `${catInfo('支出', k).icon} ${esc(k)} ${yen(x)}`).join('　')}</div>` : ''}`;
  renderRepHist();
}
function renderRepHist() {
  $('#r-hist').innerHTML = S.reports.length ? `<div class="tx-group">${S.reports.map((r, i) => `<button class="tx" data-rep="${i}">
    <div class="ico" style="background:var(--brand-soft)">${icon('calendar')}</div>
    <div class="mid"><b>${esc(r.label)} ${r.from.slice(5).replace('-', '/')} – ${r.to.slice(5).replace('-', '/')}</b><small>收入 ${yen(r.income)}・支出 ${yen(r.expense)}</small></div>
    <div class="amt faint">${icon('chevR')}</div></button>`).join('')}</div>` : `<div class="card empty"><span class="em">${icon('bulb')}</span>產生的報告會保存在這裡</div>`;
  $$('[data-rep]').forEach(b => b.onclick = () => {
    const r = S.reports[Number(b.dataset.rep)];
    openSheet('detail', `${r.label} ${r.from} ~ ${r.to}`, `<div class="card"><div class="sum3"><div><small>收入</small><b class="num inc">${yen(r.income)}</b></div><div><small>支出</small><b class="num exp">${yen(r.expense)}</b></div><div><small>結餘</small><b class="num">${yen(r.net)}</b></div></div></div><div class="card advice">${adviceHtml(r.advice)}</div>`);
  });
}
async function genReport() {
  if (!canOnline()) return toast(navigator.onLine ? '請先連線 Google 試算表' : '離線中：上方是本機統計，AI 建議需要網路');
  busy(true, 'AI 分析中…', '正在整理收支並產生省錢建議');
  try {
    if (pendingCount()) await sync();
    const r = await api('report', { type: S.rType, refDate: S.rRef });
    $('#r-out').innerHTML = `<div class="card"><h3>${icon('bulb', 'ii')} ${r.label}・AI 分析與建議</h3><div class="advice">${adviceHtml(r.advice)}</div></div>`;
    S.reports = await api('reports'); await persist('reports'); renderRepHist();
  } catch (e) { toast('產生失敗：' + e.message, 4500); }
  busy(false);
}

// ---------- Sheets ----------
function openSheet(name, title, html) {
  const h2 = $(`#sh-${name} .sheet-h h2`), body = $(`#sh-${name} .sheet-b`);
  if (title != null && h2) h2.textContent = title;
  if (html != null && body) { body.innerHTML = html; hydrate($(`#sh-${name}`)); }
  $('#scrim-' + name).classList.add('on'); $('#sh-' + name).classList.add('on');
  if (body) body.scrollTop = 0;
}
function closeSheet(name) { $('#scrim-' + name).classList.remove('on'); $('#sh-' + name).classList.remove('on'); }
