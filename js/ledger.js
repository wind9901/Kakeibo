// IKURAですか — 帳務：交易明細、信用卡、台幣換算、帳戶明細、匯出、信用卡明細比對、NFC、多筆匯入
// （由 app.js 拆分；檔案依 index.html 的順序載入，彼此共用全域函式）
'use strict';
// ---------- 交易明細 ----------
function groupHtml(t) {
  if (!t.group) return '';
  const sib = S.txs.filter(x => x.group === t.group);
  if (sib.length < 2) return '';
  return `<div class="rc-sec">同一張收據拆成 ${sib.length} 筆</div><div class="form-group">${sib.map(x => `<div class="kv"><span>${catInfo('支出', x.category).icon} ${esc(x.category)}${x.id === t.id ? '（這筆）' : ''}</span><span class="num">${money(x.original, x.currency)}</span></div>`).join('')}<div class="kv"><span>收據合計</span><span class="num">${money(sib.reduce((a, x) => a + x.original, 0), t.currency)}</span></div></div>`;
}
function openDetail(id) {
  const t = S.txs.find(x => x.id === id);
  if (!t) return;
  const c = catInfo(t.type, t.category);
  const sign = t.type === '收入' ? '+' : t.type === '支出' ? '-' : '';
  const am = accMap(), acc = am[t.account];
  // ---- 右欄直接編輯（改完離開欄位就自動儲存）----
  const accOpts = sel => visibleAccounts().concat(S.meta.accounts.filter(a => a.name === sel && !visibleAccounts().includes(a)))
    .map(a => `<option value="${esc(a.name)}" ${a.name === sel ? 'selected' : ''}>${esc(a.name)}${a.currency === 'TWD' ? '（台幣）' : ''}</option>`).join('');
  const catOpts = cats(t.type).map(x => `<option ${x.name === t.category ? 'selected' : ''}>${esc(x.name)}</option>`).join('') + (cats(t.type).some(x => x.name === t.category) ? '' : `<option selected>${esc(t.category)}</option>`);
  const f = [];
  f.push(`<div class="frow"><label>日期</label><input type="date" data-f="date" value="${esc(t.date)}"></div>`);
  f.push(`<div class="frow"><label>分類</label><select data-f="category">${catOpts}</select></div>`);
  f.push(`<div class="frow"><label>子分類</label><select data-f="sub">${subOptions(t.type, t.category, t.sub || '')}</select></div>`);
  if (t.type === '振替') {
    f.push(`<div class="frow"><label>轉出</label><select data-f="account">${accOpts(t.account)}</select></div>`);
    f.push(`<div class="frow"><label>轉入</label><select data-f="toAccount">${accOpts(t.toAccount)}</select></div>`);
    f.push(`<div class="frow"><label>轉入金額</label><input data-f="toAmount" inputmode="decimal" value="${esc(t.toAmount || '')}" placeholder="同轉出金額"></div>`);
  } else {
    f.push(`<div class="frow"><label>${t.type === '支出' ? '付款' : '存入'}</label><select data-f="account">${accOpts(t.account)}</select></div>`);
    if (t.type === '支出' && acc && acc.type === '信用卡') f.push(`<div class="frow"><label>分期</label><select data-f="inst"><option value="0">一次付清</option>${INST_OPTS.concat(instN(t) && !INST_OPTS.includes(instN(t)) ? [instN(t)] : []).map(n => `<option value="${n}" ${instN(t) === n ? 'selected' : ''}>分 ${n} 期</option>`).join('')}</select></div>`);
    f.push(`<div class="frow"><label>店家</label><input data-f="store" value="${esc(t.store || '')}" placeholder="選填"></div>`);
  }
  f.push(`<div class="frow"><label>備註</label><input data-f="note" value="${esc(t.note || '')}" placeholder="選填"></div>`);
  if (t.type !== '振替') {
    f.push(`<div class="frow"><div class="grow">出差<small>另計，不算日常開銷</small></div><label class="switch"><input type="checkbox" data-f="trip" ${t.trip ? 'checked' : ''}><span></span></label></div>`);
    if (t.trip) { const auto = tripCover(t.date); f.push(`<div class="frow"><label>哪次出差</label><select data-f="tripId"><option value="1" ${t.trip === '1' ? 'selected' : ''}>依日期自動${auto ? `（${esc(auto.name)}）` : '（未分配）'}</option>${tripsAll().map(r => `<option value="${esc(r.id)}" ${t.trip === r.id ? 'selected' : ''}>${esc(r.name)}　${tripRange(r)}</option>`).join('')}</select></div>`); }
    if (!t.trip) f.push(`<div class="frow"><div class="grow">代購<small>幫別人買的，不算日常開銷${t.items && t.items.length > 1 ? '（只有部分品項是代購：按「編輯」在品項點「代」）' : ''}</small></div><label class="switch"><input type="checkbox" data-f="proxy" ${isProxy(t) ? 'checked' : ''}><span></span></label></div>`);
    if (!t.trip && !isProxy(t)) f.push(`<div class="frow"><div class="grow">計入日常開銷<small>${!t.excl && defaultExcluded(t) ? '車貸／購車預設不計入' : '算進本月支出與省錢建議'}</small></div><label class="switch"><input type="checkbox" data-f="daily" ${isExcluded(t) ? '' : 'checked'}><span></span></label></div>`);
  }
  // 只能看的資訊
  const info = [];
  if (t.currency !== 'JPY') info.push(['日圓金額', yen(t.jpy)], ['匯率', `1 NT$ = ${t.rate} 円${t.rateEstimated ? '（估算）' : ''}`]);
  else if (Number(t.twd) > 0 && wantsTwd(acc)) info.push(['台幣換算', `${money(t.twd, 'TWD')}（1 NT$ ≈ ${(t.jpy / t.twd).toFixed(3)} 円）`]);
  if (instN(t)) {
    const paid = acc ? Math.min(instN(t), Math.max(0, monthsBetween(cardKey(acc, t.date), cardKey(acc, today())))) : 0;
    info.push(['分期', `${instLabel(t)}・已過 ${paid}/${instN(t)} 期`]);
  }
  if (t.liters || t.odo) info.push(['加油', [t.liters ? t.liters + ' L' : '', t.unitPrice ? '¥' + t.unitPrice + '/L' : '', t.odo ? t.odo.toLocaleString() + ' km' : ''].filter(Boolean).join('・')]);
  info.push(['來源', (t.source || '手動') + (t._pending ? '・待同步' : '')]);
  const tel = (t.storePhone || '').replace(/[^\d+]/g, '');
  const mapQ = encodeURIComponent([t.store, t.storeAddress].filter(Boolean).join(' '));
  const storeInfo = t.storeAddress || t.storePhone ? `<div class="rc-store-info">${t.storeAddress ? esc(t.storeAddress) + '<br>' : ''}${t.storePhone ? 'TEL ' + esc(t.storePhone) : ''}
      <div class="call-row">${tel ? `<a href="tel:${tel}">${icon('phone')}打電話</a>` : ''}${t.store ? `<a href="https://www.google.com/maps/search/?api=1&query=${mapQ}" target="_blank" rel="noopener">${icon('map')}地圖</a>` : ''}</div></div>` : '';
  const items = t.items && t.items.length ? `<hr class="rc-cut"><div class="rc-sec">品項 ${t.items.length}</div>${t.items.map(i =>
    `<div class="rc-item"><span class="nm">${i.proxy ? '<span class="badge proxy">代購</span> ' : ''}${esc(i.name_zh || i.name || '（未命名）')}${i.name && i.name_zh && i.name !== i.name_zh ? `<small>${esc(i.name)}</small>` : ''}</span>${i.qty > 1 ? `<span class="q">×${i.qty}</span>` : ''}<span class="p num">${money(i.subtotal, t.currency)}${i.tax ? `<small class="faint"> +${i.tax}%</small>` : ''}</span></div>`).join('')}` : '';
  const grp = groupHtml(t);
  const dd = new Date(t.date + 'T00:00:00');
  const html = `<div class="rcpt-wrap"><div class="rcpt">
    <div class="det-hero"><div class="ico" style="background:${hashTint(t.category)}">${c.icon}</div>
      <div class="rc-store">${esc(t.type === '振替' ? (t.category || '振替') : (t.store || t.category))}</div>
      <div class="rc-meta">${esc(t.date.replace(/-/g, '/'))}（${'日一二三四五六'[dd.getDay()] || ''}）・${esc(t.type)}${t.account ? '・' + esc(t.account) : ''}</div></div>
    ${storeInfo}${items}
    <hr class="rc-cut">
    <div class="rc-total"><span>${t.type === '收入' ? '收入' : t.type === '振替' ? '金額' : '合計'}</span><div class="det-amt"><span class="num ${t.type === '收入' ? 'inc' : ''}">${sign}${t.currency === 'TWD' ? 'NT$' : '¥'}</span><input class="num ${t.type === '收入' ? 'inc' : ''}" data-f="original" inputmode="decimal" value="${esc(t.original)}" aria-label="金額"></div></div>
    <div class="rc-saved"><span class="det-saved" id="det-saved"></span></div>
    <hr class="rc-cut">
    <div class="form-group det-form">${f.join('')}</div>
    <hr class="rc-cut">
    <div class="form-group">${info.map(r => `<div class="kv"><span>${r[0]}</span><span>${esc(r[1])}</span></div>`).join('')}</div>
    ${grp ? '<hr class="rc-cut">' + grp : ''}
    <div class="rc-foot"><div class="rc-bar"></div><small>No. ${esc(String(t.id).slice(-12).toUpperCase())}</small><div class="rc-thanks">IKURAですか — ありがとうございました</div></div>
  </div></div>
    <div class="btn-row det-act" style="margin-top:6px"><button class="btn danger" data-d="del">${icon('trash')}刪除</button><button class="btn sec copy" data-d="copy">${icon('copy')}複製</button><button class="btn sec" data-d="edit">${icon('pencil')}編輯</button></div>
    <div class="hint" style="text-align:center;margin-top:8px">直接修改上面的欄位，離開欄位後會自動儲存。品項、幣別等請按「編輯」。</div>`;
  const inPane = isWide() && S.page === 'list';
  let root;
  if (inPane) {
    S.selTx = id; root = $('#l-pane'); root.innerHTML = html;
    $$('#l-list .tx').forEach(b => b.classList.toggle('sel', b.dataset.id === id));
  } else { openSheet('detail', '', html); root = $('#d-body'); }
  $$('[data-f]', root).forEach(el => {
    el.addEventListener('change', () => patchTx(id, el.dataset.f, el.type === 'checkbox' ? el.checked : el.value, root, inPane));
    if (el.tagName === 'INPUT' && el.type !== 'checkbox' && el.type !== 'date') el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); el.blur(); } });
  });
  const amtIn = $('[data-f=original]', root);
  const fit = () => { amtIn.style.width = (Math.max(2, String(amtIn.value).length) + 0.8) + 'ch'; };
  amtIn.addEventListener('input', fit); fit();
  $('[data-d=copy]', root).onclick = () => {
    const cur = S.txs.find(x => x.id === id) || t;
    closeSheet('detail');
    setTimeout(() => { openEntry({ tx: cur, copy: true }); toast(`已複製，日期改為今天（${fmtMD(today())}）`, 2200); }, inPane ? 0 : 200);
  };
  $('[data-d=edit]', root).onclick = () => { const cur = S.txs.find(x => x.id === id) || t; closeSheet('detail'); setTimeout(() => openEntry({ tx: cur }), inPane ? 0 : 200); };
  $('[data-d=del]', root).onclick = async () => {
    const keep = JSON.parse(JSON.stringify(S.txs.find(x => x.id === t.id) || t));
    await localDeleteTx(t.id); closeSheet('detail'); S.selTx = null; renderPage(); renderSync(); sync();
    toastAct('已刪除', '復原', async () => { await localSaveTx(keep, false); renderPage(); renderSync(); sync(); toast('已復原'); });
  };
}
/** 明細右欄的單一欄位修改 → 重新計算相關金額後存檔 */
async function patchTx(id, field, value, root, inPane) {
  const t = S.txs.find(x => x.id === id); if (!t) return;
  const n = Object.assign({}, t);
  const am = accMap();
  const flash = (msg, bad) => { const el = $('#det-saved', root); if (el) { el.textContent = msg; el.className = 'det-saved on' + (bad ? ' bad' : ''); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2200); } };
  if (field === 'original' || field === 'toAmount') {
    const v = parseAmt(value);
    if (field === 'original' && !(v > 0)) { flash('金額格式錯誤', true); return; }
    n[field] = field === 'toAmount' ? (v > 0 ? v : '') : v;
    // 振替改了轉出金額：兩邊同幣別（或轉入金額原本就等於轉出金額）時，轉入金額跟著改，不然貸款、帳戶餘額不會變
    if (field === 'original' && n.type === '振替') {
      const ca = accCurOf(am[n.account] || {}), cb = accCurOf(am[n.toAccount] || {});
      if (ca === cb || !(Number(t.toAmount) > 0) || Number(t.toAmount) === Number(t.original)) n.toAmount = v;
    }
  } else if (field === 'trip') { n.trip = value ? '1' : ''; if (value) n.excl = ''; }
  else if (field === 'tripId') n.trip = value || '1';
  else if (field === 'proxy') { n.proxy = value ? '1' : ''; if (n.items) n.items = n.items.map(it => Object.assign({}, it, { proxy: value ? 1 : 0 })); }
  else if (field === 'daily') { const wantEx = !value, defEx = defaultExcluded(n); n.excl = wantEx === defEx ? '' : (wantEx ? '1' : '0'); }
  else if (field === 'inst') n.inst = Number(value) > 1 ? Number(value) : 0;
  else if (field === 'date') { if (!value) return; n.date = value; }
  else if (field === 'sub' && value === '__new') {
    const v = await askNewSub(n.category); const sel = $('[data-f=sub]', root);
    if (!v) { if (sel) sel.innerHTML = subOptions(n.type, n.category, n.sub || ''); return; }
    n.sub = v; if (sel) sel.innerHTML = subOptions(n.type, n.category, v);
  }
  else if (field === 'account' || field === 'toAccount') { if (!am[value]) return; n[field] = value; if (n.type === '振替' && n.account === n.toAccount) { flash('轉出與轉入不能相同', true); return; } }
  else n[field] = String(value).trim();
  // 金額、日期、帳戶變了 → 重算日幣／匯率／台幣換算
  if (['original', 'date', 'account', 'toAccount'].includes(field)) {
    const a = am[n.account], b = am[n.toAccount];
    const needRate = n.currency === 'TWD' || (a && a.currency === 'TWD') || (n.type === '振替' && b && b.currency === 'TWD');
    let r = { rate: 1 };
    if (needRate || (n.currency === 'JPY' && n.type !== '振替' ? wantsTwd(a) : (wantsTwd(a) || wantsTwd(b)))) r = await getRate(n.date);
    if (n.currency === 'TWD') { n.rate = r.rate; n.rateEstimated = !!r.est; n.jpy = Math.round(n.original * r.rate); }
    else { n.jpy = n.original; if (needRate) { n.rate = r.rate; n.rateEstimated = !!r.est; } }
    n.twd = n.currency === 'JPY' && (wantsTwd(a) || (n.type === '振替' && wantsTwd(b))) && !r.est && r.rate > 1 ? twdOf(n.jpy, r.rate) : 0;
    if (n.type === '支出' && !(a && a.type === '信用卡')) n.inst = 0;
  }
  try {
    await localSaveTx(n, !t._pending);
    flash('✓ 已儲存');
    // 只重畫列表，不重畫正在編輯的右欄（避免游標跳掉）
    S.keepPane = inPane;
    renderPage(); renderSync(); sync();
    S.keepPane = false;
    // 影響欄位結構的修改（帳戶類型、出差）→ 重畫這一筆
    if (['account', 'trip', 'category', 'proxy'].includes(field)) {
      if (field === 'category') { const ic = $('.det-hero .ico', root); if (ic) { ic.style.background = hashTint(n.category); ic.innerHTML = catInfo(n.type, n.category).icon; } const ss = $('[data-f=sub]', root); if (ss) ss.innerHTML = subOptions(n.type, n.category, n.sub || ''); }
      else openDetail(id);
    }
  } catch (e) { flash('儲存失敗：' + e.message, true); }
}

// ---------- 信用卡：結帳區間、額度、分期 ----------
/** 結帳日（0＝未設定；31＝月底） */
const closeDayOf = a => a && a.type === '信用卡' ? Math.min(31, Math.max(0, Math.round(Number(a.closeDay) || 0))) : 0;
function closeDate(ym, d) { const last = Number(monthEnd(ym).slice(8)); return ym + '-' + pad(Math.min(d, last)); }
/** 某天屬於哪一期帳單（以結帳日所在月份命名） */
function cardKey(a, date) {
  const d = closeDayOf(a); if (!d) return cycleKey(date);
  const ym = date.slice(0, 7);
  return date <= closeDate(ym, d) ? ym : addMonths(ym, 1);
}
function cardRange(a, ym) {
  const d = closeDayOf(a); if (!d) return cycleRange(ym);
  return { from: addDays(closeDate(addMonths(ym, -1), d), 1), to: closeDate(ym, d) };
}
const monthsBetween = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
const instN = t => t.type === '支出' && Number(t.inst) > 1 ? Math.round(Number(t.inst)) : 0;
/** 分期：第 i 期（0 起算）的金額，餘數算在第一期 */
function instAmount(total, n, i) { const per = Math.floor(total / n); return i === 0 ? Math.round((total - per * (n - 1)) * 100) / 100 : per; }
/** 這張卡某一期帳單的使用金額（分期只算當期應繳的那一期） */
function cardUsage(a, ym) {
  const r = cardRange(a, ym);
  let used = 0, n = 0;
  S.txs.forEach(t => {
    // 刷卡消費、退款，以及從卡片轉出（例：用卡片儲值 Suica）都算進帳單；繳卡費（轉入卡片）不算
    if (t.account !== a.name || (t.type !== '支出' && t.type !== '收入' && t.type !== '振替')) return;
    const amt = toDisp(a, t, amtIn(t, a.name));
    const N = instN(t);
    if (N) {
      const i = monthsBetween(cardKey(a, t.date), ym);
      if (i >= 0 && i < N) { used += instAmount(amt, N, i); n++; }
      return;
    }
    if (t.date < r.from || t.date > r.to) return;
    used += t.type === '收入' ? -amt : amt; n++;
  });
  return { used: Math.round(used * 100) / 100, n, from: r.from, to: r.to };
}
/** 分期中的消費：還沒繳完的期數與金額 */
function cardInstallments(a) {
  const now = cardKey(a, today());
  return S.txs.filter(t => t.account === a.name && instN(t)).map(t => {
    const N = instN(t), amt = toDisp(a, t, amtIn(t, a.name));
    const paid = Math.min(N, Math.max(0, monthsBetween(cardKey(a, t.date), now)));
    let left = 0; for (let i = paid; i < N; i++) left += instAmount(amt, N, i);
    return { t, N, paid, left };
  }).filter(x => x.left > 0);
}
/** 額度資訊：本期使用、未繳總額、剩餘額度 */
/** 繳款日（0＝未設定；31＝月底）與繳款月（1＝翌月、2＝翌々月） */
const payDayOf = a => a && a.type === '信用卡' ? Math.min(31, Math.max(0, Math.round(Number(a.payDay) || 0))) : 0;
const payMonOf = a => Number(a.payMonth) === 2 ? 2 : 1;
/** 某一期帳單（以結帳月命名）的扣款日 */
const payDateRaw = (a, ym) => closeDate(addMonths(ym, payMonOf(a)), payDayOf(a));
/** 實際扣款日：遇到週末、年底年初（12/31–1/3）順延到下一個營業日 */
function bizDay(d) {
  for (let i = 0; i < 7; i++) {
    const w = new Date(d + 'T12:00:00').getDay(), md = d.slice(5);
    if (w !== 0 && w !== 6 && md !== '12-31' && md !== '01-01' && md !== '01-02' && md !== '01-03') return d;
    d = addDays(d, 1);
  }
  return d;
}
const payDateOf = (a, ym) => bizDay(payDateRaw(a, ym));
/** 卡片帳單確定的金額（依帳單修正，同步到所有裝置）：{ 帳戶: { 'YYYY-MM': 金額 } } */
const billFixed = (a, ym) => { const m = (S.prefs.cardBills || {})[a.name]; return m && m[ym] != null ? Number(m[ym]) : null; };
async function setBillFixed(name, ym, v) {
  const all = S.prefs.cardBills = S.prefs.cardBills || {};
  const m = all[name] = all[name] || {};
  if (v == null) delete m[ym]; else m[ym] = v;
  // 只留最近 12 期
  Object.keys(m).sort().slice(0, -12).forEach(k => delete m[k]);
  await persist('prefs');
  const ops = await DB.all('ops');
  const old = ops.find(o => o.op === 'settings' && o.settings && o.settings.cardBills && !S.inflight.has(o.k));
  if (old) { old.settings.cardBills = all; await DB.put('ops', old); } else await DB.put('ops', { op: 'settings', settings: { cardBills: all } });
  await reload(); renderPage(); renderSync(); sync();
}
/** 日本信用卡的帳單：還沒扣款的各期（含正在累積的本期） */
function cardBills(a) {
  const now = today(), cur = cardKey(a, now);
  const out = [];
  for (let i = -3; i <= 0; i++) {
    const k = addMonths(cur, i);
    const pd = payDateOf(a, k);
    if (pd < now) continue;                       // 已扣款
    const u = cardUsage(a, k);
    const fx = billFixed(a, k);
    out.push(Object.assign(u, { key: k, payDate: pd, closed: u.to < now, est: u.used, fixed: fx, used: fx != null ? fx : u.used }));
  }
  return out;
}
/** 分期：本期之後才會請款的部分 */
function futureInstallments(a) {
  const cur = cardKey(a, today());
  let v = 0;
  S.txs.forEach(t => {
    if (t.account !== a.name || !instN(t)) return;
    const N = instN(t), amt = toDisp(a, t, amtIn(t, a.name));
    for (let i = 0; i < N; i++) if (monthsBetween(cur, addMonths(cardKey(a, t.date), i)) > 0) v += instAmount(amt, N, i);
  });
  return v;
}
function cardInfo(a, bal) {
  const u = cardUsage(a, cardKey(a, today()));
  // 台灣的卡：額度以台幣填寫，日幣顯示時用最新匯率換算
  let limit = Number(a.limit) || 0;
  if (limit && a.currency === 'JPY' && wantsTwd(a) && !showsTwd(a)) limit = Math.round(limit * latestRate());
  if (closeDayOf(a) && payDayOf(a)) {
    // 有設繳款日：未繳＝還沒扣款的各期帳單＋之後的分期（不靠帳戶餘額，期初餘額不準也不影響）
    const bills = cardBills(a);
    const due = bills.find(b => b.closed) || bills[0] || null;   // 下一次要繳的帳單
    // 依消費日估算的未繳總額；帳單確定金額不同時（有消費晚入帳、跨到下一期），以較大的為準
    const byUsage = bills.reduce((s2, b) => s2 + b.est, 0);
    const byBill = bills.reduce((s2, b) => s2 + b.used, 0);
    const owed = Math.round((Math.max(byUsage, byBill) + futureInstallments(a)) * 100) / 100;
    // 已確定的帳單比估算少 → 少掉的部分會出現在下一期
    const shift = bills.filter(b => b.fixed != null && b.closed).reduce((s2, b) => s2 + (b.est - b.fixed), 0);
    if (shift > 0) u.used = Math.round((u.used + shift) * 100) / 100;
    return Object.assign(u, { limit, owed, left: limit ? limit - owed : 0, bills, due, jp: true });
  }
  const owed = Math.max(u.used, bal < 0 ? -bal : 0);
  return Object.assign(u, { limit, owed, left: limit ? limit - owed : 0 });
}
function instLabel(t) {
  const N = instN(t); if (!N) return '';
  return `分 ${N} 期・每期約 ${money(instAmount(t.original, N, 1), t.currency)}`;
}

// ---------- 台幣換算（Richart 等台灣發行的卡）----------
/** 這個帳戶的日幣消費要不要備註台幣（手動設定優先；名稱有 Richart 時預設開啟） */
const wantsTwd = a => !!a && a.currency === 'JPY' && (a.showTwd === '1' || (a.showTwd !== '0' && /richart/i.test(a.name)));
const needsTwd = t => { if (t.currency !== 'JPY' || Number(t.twd) > 0) return false; const am = accMap(); const tw = a => wantsTwd(a) || (!!a && a.currency === 'TWD'); return tw(am[t.account]) || (t.type === '振替' && tw(am[t.toAccount])); };
/** 台灣的卡：可以切換用台幣顯示（帳戶設定同步；舊版後端沒有這欄時存在這台裝置） */
const dispCur = a => !a ? 'JPY' : a.currency === 'JPY' && wantsTwd(a) && (REG() === 'tw' || (a.dispCur || (S.prefs.accCur || {})[a.name]) === 'TWD') ? 'TWD' : a.currency;
const showsTwd = a => !!a && a.currency === 'JPY' && dispCur(a) === 'TWD';
/** 這筆交易當天的匯率（1 台幣 = ? 日圓）：記帳時的匯率 → 台幣換算欄 → 當天匯率快取 → 最新匯率 */
function txRate(t) {
  if (t.currency === 'TWD' && t.rate > 0) return t.rate;
  if (Number(t.twd) > 0 && t.jpy > 0) return t.jpy / t.twd;
  const h = S.rates[t.date]; return h && h.rate > 0 ? h.rate : latestRate();
}
/** 日幣帳戶的金額 → 顯示幣別（台幣時用消費日當天匯率換算） */
const toDisp = (a, t, v) => showsTwd(a) ? Math.round(v / txRate(t)) : v;
const accDeltaDisp = (t, a) => toDisp(a, t, accDelta(t, a.name));
/** 帳戶餘額（顯示幣別）：期初用最新匯率，每筆用各自當天的匯率 */
function dispBalance(a) {
  if (!showsTwd(a)) return null;
  let b = (Number(a.initial) || 0) / latestRate();
  S.txs.forEach(t => { if (t.account === a.name || t.toAccount === a.name) b += accDeltaDisp(t, a); });
  return Math.round(b);
}
const twdOf = (jpy, rate) => rate > 0 ? Math.round(jpy / rate) : 0;
let twdBusy = false;
/** 補上缺少的台幣換算（依每筆的消費日期查當天匯率），一次寫回試算表 */
async function fillTwdAll() {
  if (twdBusy || !navigator.onLine) return;
  const todo = S.txs.filter(t => needsTwd(t) && !t._pending);
  if (!todo.length) return;
  twdBusy = true;
  try {
    const dates = [...new Set(todo.map(t => t.date))];
    const rates = {};
    for (let i = 0; i < dates.length; i += 4) {
      await Promise.all(dates.slice(i, i + 4).map(async d => { const r = await getRate(d); if (!r.est && r.rate > 0) rates[d] = r.rate; }));
    }
    const items = [];
    for (const t of todo) {
      if (!rates[t.date]) continue;
      const cur = await DB.get('tx', t.id); if (!cur || cur._pending) continue;
      cur.twd = twdOf(cur.jpy, rates[t.date]);
      await DB.put('tx', cur); items.push({ id: cur.id, twd: cur.twd });
    }
    if (items.length) {
      for (let i = 0; i < items.length; i += 300) await DB.put('ops', { op: 'twdFill', items: items.slice(i, i + 300) });
      await reload(); renderPage(); renderSync(); sync();
    }
  } finally { twdBusy = false; }
}

// ---------- 分析細項（點擊後往下看）----------
const PAY_GROUPS = { card: '信用卡', cash: '現金', other: '電子錢包・銀行' };
function payGroupOf(type) { return type === '信用卡' ? 'card' : type === '現金' ? 'cash' : 'other'; }
function drillBase(ym) { return RT().filter(t => t.type === '支出' && isDaily(t) && inCycle(t, ym)); }
function openDrill(level) { S.drill = [level]; renderDrill(); openSheet('drill'); }
function drillPush(level) { S.drill.push(level); renderDrill(); $('#drill-body').scrollTop = 0; }
function drillBack() { if (S.drill && S.drill.length > 1) { S.drill.pop(); renderDrill(); } else closeSheet('drill'); }
function drRow(attrs, ico, tint, name, sub, v, vs, pct) {
  return `<button class="dr-row" ${attrs}><div class="ico" style="background:${tint}">${ico}</div>
    <div class="nm"><b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}${pct != null ? `<div class="track"><div class="fill" style="width:${Math.max(1, pct)}%"></div></div>` : ''}</div>
    <div class="v num">${v}${vs ? `<small>${vs}</small>` : ''}</div><span class="chev">›</span></button>`;
}
function drillTxHtml(list) {
  const groups = {}; list.forEach(t => (groups[t.date] = groups[t.date] || []).push(t));
  return Object.keys(groups).sort().reverse().map(d => {
    const sum = groups[d].reduce((s, t) => s + t.jpy, 0);
    return `<div class="tx-group"><div class="tx-day"><span>${fmtMD(d)}（${'日一二三四五六'[new Date(d + 'T12:00:00').getDay()]}）</span><span class="num">${rm(sum)}</span></div>${groups[d].map(txRow).join('')}</div>`;
  }).join('') || `<div class="card empty"><span class="em">${icon('inbox')}</span>沒有紀錄</div>`;
}
function renderDrill() {
  if (!S.drill || !S.drill.length) return;
  const L = S.drill[S.drill.length - 1];
  const am = accMap();
  let txs = drillBase(L.ym);
  if (L.group) txs = txs.filter(t => payGroupOf(am[t.account] ? am[t.account].type : '') === L.group);
  if (L.acc) txs = txs.filter(t => t.account === L.acc);
  if (L.cat) txs = txs.filter(t => (t.category || '其他') === L.cat);
  if (L.sub != null) txs = txs.filter(t => (t.sub || '') === L.sub);
  if (L.store) txs = txs.filter(t => t.store === L.store);
  const total = txs.reduce((s, t) => s + t.jpy, 0);
  const title = L.acc || (L.sub != null ? (L.sub || '未分細項') : '') || L.store || L.cat || PAY_GROUPS[L.group] || '';
  $('#sh-drill h2').textContent = title;
  const crumbs = [cycleLabelHtml(L.ym)].concat(S.drill.slice(0, -1).map(x => esc(x.acc || (x.sub != null ? x.sub || '未分細項' : '') || x.store || x.cat || PAY_GROUPS[x.group]))).join(' › ');
  const head = `<div class="dr-head"><small>${crumbs}</small><b class="num">${rm(total)}</b><small>${txs.length} 筆</small></div>`;
  let body = '';
  const agg = (keyFn) => { const m = {}; txs.forEach(t => { const k = keyFn(t); const o = m[k] || (m[k] = { v: 0, n: 0 }); o.v += t.jpy; o.n++; }); return Object.entries(m).sort((a, b) => b[1].v - a[1].v); };
  const all = `<div class="form-group">${drRow('data-dall="1"', icon('receipt'), 'var(--surface-2)', '查看全部明細', txs.length + ' 筆', rm(total))}</div>`;
  if (L.all || L.sub != null || L.store) {
    body = drillTxHtml(txs);
  } else if (L.group && !L.acc) {
    // 第二層：這個支付方式底下各帳戶（例：各張信用卡）
    const rows = agg(t => t.account);
    const mx = Math.max(1, ...rows.map(r => r[1].v));
    body = `<div class="set-h">各帳戶</div><div class="form-group">${rows.map(([k, o]) => {
      const a = am[k] || {};
      let sub = `${o.n} 筆・${Math.round(o.v / total * 100)}%`;
      if (a.type === '信用卡' && closeDayOf(a)) { const u = cardUsage(a, cardKey(a, today())); sub += `・本期帳單 ${money(u.used, dispCur(a))}`; }
      return drRow(`data-dacc="${esc(k)}"`, typeIcon(a.type), hashTint(k), k, sub, rm(o.v), '', o.v / mx * 100);
    }).join('')}</div>` + all;
  } else if (L.cat && !L.acc) {
    // 第二層：分類底下的細項
    const rows = agg(t => t.sub || '');
    const mx = Math.max(1, ...rows.map(r => r[1].v));
    body = `<div class="set-h">細項</div><div class="form-group">${rows.map(([k, o]) =>
      drRow(`data-dsub="${esc(k)}"`, catInfo('支出', L.cat).icon, hashTint(L.cat + k), k || '未分細項', `${o.n} 筆・${Math.round(o.v / total * 100)}%`, rm(o.v), '', o.v / mx * 100)).join('')}</div>`;
    const st = agg(t => t.store || '').filter(r => r[0]).slice(0, 5);
    if (st.length) body += `<div class="set-h">常去店家</div><div class="form-group">${st.map(([k, o]) => drRow(`data-dstore="${esc(k)}"`, icon('store'), 'var(--surface-2)', k, o.n + ' 次', rm(o.v))).join('')}</div>`;
    body += all;
  } else if (L.acc) {
    // 第三層：某帳戶底下依分類
    const rows = agg(t => t.category || '其他');
    const mx = Math.max(1, ...rows.map(r => r[1].v));
    body = `<div class="set-h">依分類</div><div class="form-group">${rows.map(([k, o]) =>
      drRow(`data-dcat="${esc(k)}"`, catInfo('支出', k).icon, hashTint(k), k, `${o.n} 筆・${Math.round(o.v / total * 100)}%`, rm(o.v), '', o.v / mx * 100)).join('')}</div>`;
    body += `<div class="set-h">明細</div>${drillTxHtml(txs)}`;
  } else {
    body = drillTxHtml(txs);
  }
  const root = $('#drill-body');
  root.innerHTML = head + body;
  bindTx(root);
  const base = Object.assign({}, L); delete base.all;
  $$('[data-dacc]', root).forEach(b => b.onclick = () => drillPush(Object.assign({}, base, { acc: b.dataset.dacc })));
  $$('[data-dsub]', root).forEach(b => b.onclick = () => drillPush(Object.assign({}, base, { sub: b.dataset.dsub })));
  $$('[data-dcat]', root).forEach(b => b.onclick = () => drillPush(Object.assign({}, base, { cat: b.dataset.dcat, sub: undefined, all: true })));
  $$('[data-dstore]', root).forEach(b => b.onclick = () => drillPush(Object.assign({}, base, { store: b.dataset.dstore, sub: undefined, all: true })));
  $$('[data-dall]', root).forEach(b => b.onclick = () => drillPush(Object.assign({}, base, { all: true, sub: L.cat ? undefined : L.sub })));
}

// ---------- 帳戶明細 ----------
/** 這筆紀錄對某帳戶的增減（以該帳戶幣別） */
function accDelta(t, name) {
  let d = 0;
  if (t.account === name) d += (t.type === '收入' ? 1 : -1) * amtIn(t, name);
  if (t.type === '振替' && t.toAccount === name) d += amtIn(t, name, 'to');
  return Math.round(d * 100) / 100;
}
function openAccount(name, period, kind) {
  const a = accMap()[name]; if (!a) return;
  const same = S.accView && S.accView.name === name;
  // 信用卡有設結帳日時，期間改用帳單區間（上次結帳日隔天 ～ 這次結帳日）
  const isCard = a.type === '信用卡' && !!closeDayOf(a);
  const keyNow = isCard ? cardKey(a, today()) : cycleKey(today());
  S.accView = { name, period: period || (same ? S.accView.period : keyNow), kind: kind || (same ? S.accView.kind : '全部') || '全部' };
  const per = S.accView.period, kd = S.accView.kind;
  const all = S.txs.filter(t => t.account === name || t.toAccount === name)
    .sort((x, y) => x.date.localeCompare(y.date) || (x.createdAt || 0) - (y.createdAt || 0));
  const cur = dispCur(a), tw = showsTwd(a);
  const dl0 = t => tw ? accDeltaDisp(t, a) : accDelta(t, name);
  let bal = tw ? (Number(a.initial) || 0) / latestRate() : Number(a.initial) || 0;
  const bals = {}; all.forEach(t => { bal += dl0(t); bals[t.id] = Math.round(bal * 100) / 100; });
  bal = Math.round(bal * 100) / 100;
  const r = per === 'all' ? null : isCard ? cardRange(a, per) : cycleRange(per);
  const inPer = all.filter(t => !r || (t.date >= r.from && t.date <= r.to));
  const list = inPer.filter(t => kd === '全部' || t.type === kd).reverse();
  let pin = 0, pout = 0; list.forEach(t => { const d = dl0(t); if (d > 0) pin += d; else pout -= d; });
  const kCount = k => inPer.filter(t => t.type === k).length;
  const perLabel = per === 'all' ? '全部期間' : isCard ? `${monthLabel(per)}帳單<small class="rng">${fmtMD(r.from)} – ${fmtMD(r.to)}</small>` : cycleLabelHtml(per);
  // 信用卡：本期已使用、額度、分期
  let cardHtml = '';
  if (a.type === '信用卡') {
    const c = cardInfo(a, bal);
    const insts = cardInstallments(a);
    const pct = c.limit ? Math.min(100, Math.max(0, c.owed / c.limit * 100)) : 0;
    cardHtml = c.jp ? `<div class="card">
      ${c.bills.filter(b => b.closed).map(b => `<div class="faint" style="font-size:12.5px">${fmtMD(b.payDate)} 繳款（${fmtMD(b.from)} – ${fmtMD(b.to)} 的消費）</div>
      <div style="display:flex;align-items:baseline;gap:8px;margin:2px 0 8px"><span class="num" style="font-size:24px;font-weight:800">${money(b.used, cur)}</span>
        <span class="badge ${b.fixed != null ? '' : 'inst'}">${b.fixed != null ? '帳單金額' : '依消費估算'}</span>
        <a href="#" data-bill="${b.key}" data-est="${b.est}" style="margin-left:auto;font-size:12.5px;font-weight:650;color:var(--brand-ink)">${b.fixed != null ? '修改' : '輸入帳單金額'}</a></div>
      ${b.fixed != null && Math.round(b.fixed) !== Math.round(b.est) ? `<div class="faint" style="font-size:11.5px;margin:-4px 0 8px">依消費估算 ${money(b.est, cur)}，差額 ${money(b.est - b.fixed, cur)} 視為晚入帳、算到下一期</div>` : ''}`).join('')}
      <div class="faint" style="font-size:12.5px">本期已用（${fmtMD(c.from)} – ${fmtMD(c.to)}・${fmtMD(payDateOf(a, cardKey(a, today())))} 繳款）</div>
      <div class="num" style="font-size:${c.bills.some(b => b.closed) ? 18 : 24}px;font-weight:800;margin-top:2px">${money(c.used, cur)}</div>
      ${c.limit ? `<div class="limit-bar ${pct > 85 ? 'warn' : ''}"><div style="width:${pct}%"></div></div>
      <div class="faint num" style="font-size:12px;display:flex;justify-content:space-between"><span>總額度 ${money(c.limit, cur)}</span><span>可用額度 <b class="${c.left < 0 ? 'exp' : ''}">${money(c.left, cur)}</b></span></div>` : ''}
      ${insts.length ? `<div class="faint" style="font-size:12px;margin-top:6px">分期中 ${insts.length} 筆・未到期 ${money(insts.reduce((s2, x) => s2 + x.left, 0), cur)}</div>` : ''}
      <div class="faint" style="font-size:11.5px;margin-top:6px">可用額度＝總額度 − 還沒扣款的所有消費 − 之後的分期。卡片公司是依「入帳日」分期，月底的消費可能晚入帳、算到下一期；拿到帳單後按「輸入帳單金額」就會跟帳單一致。和卡片 App 的可用額度不同時，多半是有消費還沒記錄，可以用「對帳」補上。</div>
    </div>` : closeDayOf(a) || c.limit ? `<div class="card">
      <div class="faint" style="font-size:12.5px">本期已使用（${fmtMD(c.from)} – ${fmtMD(c.to)}・每月 ${closeDayOf(a) === 31 ? '月底' : closeDayOf(a) + ' 日'}結帳）</div>
      <div class="num" style="font-size:24px;font-weight:800;margin-top:2px">${money(c.used, cur)}</div>
      ${c.limit ? `<div class="limit-bar ${pct > 85 ? 'warn' : ''}"><div style="width:${pct}%"></div></div>
      <div class="faint num" style="font-size:12px;display:flex;justify-content:space-between"><span>總額度 ${money(c.limit, cur)}</span><span>剩餘額度 <b class="${c.left < 0 ? 'exp' : ''}">${money(c.left, cur)}</b></span></div>` : ''}
      ${insts.length ? `<div class="faint" style="font-size:12px;margin-top:6px">分期中 ${insts.length} 筆・未到期 ${money(insts.reduce((s2, x) => s2 + x.left, 0), cur)}</div>` : ''}
    </div>` : `<div class="hint" style="margin:-4px 0 10px"><a href="#" data-aa="setclose">設定結帳日與額度</a>，就能看本期已使用與剩餘額度。</div>`;
  }
  const groups = {}; list.forEach(t => (groups[t.date] = groups[t.date] || []).push(t));
  const rowsHtml = Object.keys(groups).map(d => `<div class="tx-group"><div class="tx-day"><span>${fmtMD(d)}（${'日一二三四五六'[new Date(d + 'T12:00:00').getDay()]}）</span></div>${groups[d].map(t => {
    const dl = dl0(t), c = catInfo(t.type, t.category);
    const title = t.type === '振替' ? (t.account === name ? `→ ${t.toAccount}` : `← ${t.account}`) : (t.store || t.sub || t.category);
    const sub = t.type === '振替' ? t.category : [t.category + (t.sub ? '／' + t.sub : ''), t.note].filter(Boolean).join('・');
    return `<button class="tx" data-id="${esc(t.id)}"><div class="ico" style="background:${hashTint(t.category)}">${c.icon}</div>
      <div class="mid"><b>${esc(title)}</b><small>${t.trip ? `<span class="badge trip">${icon('plane', 'ii')}出差</span> ` : ''}${isProxy(t) ? '<span class="badge proxy">代購</span> ' : isExcluded(t) ? '<span class="badge excl">不計入</span> ' : ''}${instN(t) ? `<span class="badge inst">分${instN(t)}期</span> ` : ''}${esc(sub)}</small></div>
      <div class="amt num ${dl > 0 ? 'inc' : ''}">${dl > 0 ? '+' : ''}${money(dl, cur)}${tw ? `<small class="twd">${money(accDelta(t, name), 'JPY')}</small>` : Number(t.twd) > 0 && wantsTwd(a) ? `<small class="twd">≈ ${money(t.twd, 'TWD')}</small>` : ''}<small>餘額 ${money(bals[t.id], cur)}</small></div></button>`;
  }).join('')}</div>`).join('');
  const isIC = /suica|pasmo|icoca|kitaca|sapica|manaca|toica|nimoca|sugoca|はやかけん|pitapa/i.test(name) || a.type === '電子錢包';
  $('#acc-edit').classList.remove('hidden');
  openSheet('acc', name, `<div class="acc-view">
    ${a.currency === 'JPY' && wantsTwd(a) ? `<div class="seg" id="acc-cur" style="margin:8px 0 0"><button class="${tw ? '' : 'on'}" data-acur="JPY">¥ 日圓</button><button class="${tw ? 'on' : ''}" data-acur="TWD">NT$ 台幣</button></div>` : ''}
    <div class="card" style="margin-top:8px"><div class="faint" style="font-size:12.5px">${esc(a.type)}${cur === 'TWD' ? '・台幣' : ''}・目前餘額${tw ? '（依各筆消費日匯率換算）' : ''}</div>
      <div class="num" style="font-size:30px;font-weight:800;margin:2px 0 4px" ${a.type === '信用卡' && bal < 0 ? 'class="exp"' : ''}>${money(bal, cur)}</div>
      ${a.type === '信用卡' ? `<div class="hint" style="margin:0">${bal < 0 ? '未繳金額 ' + money(-bal, cur) : '目前沒有未繳金額'}</div>` : ''}</div>
    ${cardHtml}
    <div class="msw" style="margin-bottom:10px"><button data-ap="-1">${icon('chevL')}</button><b>${perLabel}</b><button data-ap="1">${icon('chevR')}</button></div>
    <div class="chips"><button class="chip ${per === 'all' ? 'on' : ''}" data-ap="all">全部期間</button><button class="chip ${per !== 'all' ? 'on' : ''}" data-ap="now">${isCard ? '本期帳單' : '本期'}</button></div>
    <div class="seg" id="acc-kind" style="margin-bottom:10px">${['全部', '支出', '收入', '振替'].map(k => `<button class="${k === kd ? 'on' : ''}" data-ak="${k}">${TL(k)}${k === '全部' ? '' : `<small class="faint" style="margin-left:3px">${kCount(k)}</small>`}</button>`).join('')}</div>
    ${kd === '全部' ? `<div class="card sum3"><div><small>流入</small><b class="num inc">${money(pin, cur)}</b></div><div><small>流出</small><b class="num exp">${money(pout, cur)}</b></div><div><small>筆數</small><b class="num">${list.length}</b></div></div>`
      : `<div class="card sum3"><div><small>${kd}合計</small><b class="num ${kd === '支出' ? 'exp' : kd === '收入' ? 'inc' : ''}">${money(kd === '收入' ? pin : kd === '支出' ? pout : pin + pout, cur)}</b></div><div><small>筆數</small><b class="num">${list.length}</b></div><div><small>平均每筆</small><b class="num">${money(list.length ? Math.round((kd === '收入' ? pin : kd === '支出' ? pout : pin + pout) / list.length) : 0, cur)}</b></div></div>`}
    <div class="btn-row" style="margin-bottom:12px"><button class="btn sec" data-aa="new">${icon('plus')}用這個帳戶記一筆</button>${isIC ? (hasNFC() ? `<button class="btn sec" data-aa="nfc">${icon('nfc', 'ii')} 感應卡片</button>` : `<button class="btn sec" data-aa="ic">${icon('train', 'ii')} 匯入履歷截圖</button>`) : (a.type === '信用卡' || a.type === '銀行') ? `<button class="btn sec" data-aa="rec">${icon('doc', 'ii')} 對帳</button>` : a.type === '貸款' ? `<button class="btn sec" data-aa="loan">${icon('home', 'ii')} 貸款設定</button>` : `<button class="btn sec" data-aa="cal">校正餘額</button>`}</div>
    <div class="btn-row" style="margin:-4px 0 12px">${(a.type === '信用卡' || a.type === '銀行' || a.type === '貸款') ? `<button class="btn sec" data-aa="cal">校正餘額</button>` : ''}<button class="btn sec" data-aa="exp">${icon('download', 'ii')} 匯出明細</button></div>
    ${rowsHtml || `<div class="card empty"><span class="em">${icon('inbox')}</span>這段期間沒有紀錄</div>`}</div>`);
  const root = $('#acc-body');
  bindTx(root);
  $$('[data-ap]', root).forEach(b => b.onclick = () => {
    const v = b.dataset.ap;
    const base = per === 'all' ? keyNow : per;
    openAccount(name, v === 'all' ? 'all' : v === 'now' ? keyNow : addMonths(base, Number(v)));
  });
  $$('[data-ak]', root).forEach(b => b.onclick = () => openAccount(name, per, b.dataset.ak));
  $$('[data-acur]', root).forEach(b => b.onclick = () => setDispCur(name, b.dataset.acur));
  $$('[data-bill]', root).forEach(x => x.onclick = async e => {
    e.preventDefault();
    const k = x.dataset.bill, cur0 = billFixed(a, k);
    const v = await askText(`輸入卡片帳單（e-NAVI／明細書）上的「${Number(k.slice(5))}月消費」請求金額。\n留空則改回依消費估算。`, cur0 != null ? cur0 : Math.round(Number(x.dataset.est)));
    if (v == null) return;
    const n = parseAmt(v);
    await setBillFixed(name, k, String(v).trim() === '' ? null : (n >= 0 ? n : null));
    openAccount(name);
  });
  if ($('[data-aa=setclose]', root)) $('[data-aa=setclose]', root).onclick = e => { e.preventDefault(); closeSheet('acc'); setTimeout(() => openSettings({ edit: name }), 150); };
  $('[data-aa=new]', root).onclick = () => { closeSheet('acc'); setTimeout(() => openEntry({ account: name }), 200); };
  if ($('[data-aa=nfc]', root)) $('[data-aa=nfc]', root).onclick = () => readICCard(name);
  if ($('[data-aa=ic]', root)) $('[data-aa=ic]', root).onclick = () => { S.batchTarget = name; $('#f-pick').click(); };
  if ($('[data-aa=rec]', root)) $('[data-aa=rec]', root).onclick = () => startReconcile(name);
  if ($('[data-aa=loan]', root)) $('[data-aa=loan]', root).onclick = () => { closeSheet('acc'); setTimeout(() => openSettings({ edit: name }), 150); };
  if ($('[data-aa=cal]', root)) $('[data-aa=cal]', root).onclick = () => { calibrate(name).then(() => openAccount(name)); };
  $('[data-aa=exp]', root).onclick = () => openExport(name, per, kd);
}

/** 切換台灣卡的顯示幣別（存到帳戶設定，所有裝置一致） */
async function setDispCur(name, c) {
  const a = S.meta.accounts.find(x => x.name === name); if (!a) return;
  a.dispCur = c === 'TWD' ? 'TWD' : '';
  S.prefs.accCur = S.prefs.accCur || {}; S.prefs.accCur[name] = a.dispCur; persist('prefs');
  await persist('meta');
  await DB.put('ops', { op: 'accountUpdate', account: { name, dispCur: a.dispCur } });
  if (a.dispCur === 'TWD') { await Promise.all([...new Set(S.txs.filter(t => (t.account === name || t.toAccount === name) && !(Number(t.twd) > 0) && !S.rates[t.date]).map(t => t.date))].slice(0, 60).map(d => getRate(d).catch(() => null))); }
  openAccount(name); renderPage(); renderSync(); sync();
  if (a.dispCur === 'TWD') setTimeout(fillTwdAll, 300);
}

// ---------- 帳戶明細匯出（CSV，Excel／Numbers／Google 試算表都能開）----------
function exportPresets(a) {
  const isCard = a.type === '信用卡' && !!closeDayOf(a);
  const k = isCard ? cardKey(a, today()) : cycleKey(today());
  const rg = key => isCard ? cardRange(a, key) : cycleRange(key);
  const y = today().slice(0, 4);
  const first = S.txs.filter(t => t.account === a.name || t.toAccount === a.name).reduce((m, t) => t.date < m ? t.date : m, today());
  return [
    ['cur', isCard ? '本期帳單' : '本期', rg(k)],
    ['prev', isCard ? '上期帳單' : '上個月', rg(addMonths(k, -1))],
    ['3m', '近 3 個月', { from: rg(addMonths(k, -2)).from, to: rg(k).to }],
    ['year', y + ' 年', { from: y + '-01-01', to: y + '-12-31' }],
    ['lastyear', (Number(y) - 1) + ' 年', { from: (Number(y) - 1) + '-01-01', to: (Number(y) - 1) + '-12-31' }],
    ['all', '全部', { from: first, to: today() }],
  ];
}
function openExport(name, per, kind) {
  const a = accMap()[name]; if (!a) return;
  const pre = exportPresets(a);
  const isCard = a.type === '信用卡' && !!closeDayOf(a);
  // 預設：目前帳戶畫面看的期間
  let init = pre[0][2];
  if (per === 'all') init = pre[pre.length - 1][2];
  else if (per) init = isCard ? cardRange(a, per) : cycleRange(per);
  openSheet('detail', `匯出 ${name}`, `
    <div class="chips" id="ex-pre" style="margin-top:6px">${pre.map(p => `<button class="chip" data-ep="${p[0]}">${p[1]}</button>`).join('')}</div>
    <div class="form-group">
      <div class="frow"><label>開始</label><input type="date" id="ex-from" value="${init.from}"></div>
      <div class="frow"><label>結束</label><input type="date" id="ex-to" value="${init.to}"></div>
      <div class="frow"><label>類型</label><select id="ex-kind">${['全部', '支出', '收入', '振替'].map(k => `<option value="${k}" ${k === (kind || '全部') ? 'selected' : ''}>${TL(k)}</option>`).join('')}</select></div>
      <div class="frow"><div class="grow">包含品項明細<small>每個品項各占一列</small></div><label class="switch"><input type="checkbox" id="ex-items"><span></span></label></div>
    </div>
    <div class="card" id="ex-sum" style="font-size:14px"></div>
    <button class="btn" id="ex-go">${icon('download')}匯出 CSV</button>
    <div class="hint" style="margin-top:8px">CSV 可以用 Excel、Numbers、Google 試算表打開。手機上會跳出分享選單，可以存到「檔案」或傳給別人。</div>`);
  const sum = () => {
    const rows = exportRows(a, $('#ex-from').value, $('#ex-to').value, $('#ex-kind').value);
    const out = rows.reduce((x, r) => x + (r.delta < 0 ? -r.delta : 0), 0), inn = rows.reduce((x, r) => x + (r.delta > 0 ? r.delta : 0), 0);
    $('#ex-sum').innerHTML = rows.length ? `<div class="kv"><span>筆數</span><span class="num">${rows.length} 筆</span></div><div class="kv"><span>流出</span><span class="num exp">${money(out, a.currency)}</span></div><div class="kv"><span>流入</span><span class="num inc">${money(inn, a.currency)}</span></div>`
      : '<div class="faint" style="text-align:center;padding:6px">這個區間沒有紀錄</div>';
    $('#ex-go').disabled = !rows.length;
    $$('#ex-pre [data-ep]').forEach(b => { const p = pre.find(x => x[0] === b.dataset.ep)[2]; b.classList.toggle('on', p.from === $('#ex-from').value && p.to === $('#ex-to').value); });
  };
  $$('#ex-pre [data-ep]').forEach(b => b.onclick = () => { const p = pre.find(x => x[0] === b.dataset.ep)[2]; $('#ex-from').value = p.from; $('#ex-to').value = p.to; sum(); });
  ['#ex-from', '#ex-to', '#ex-kind'].forEach(id => $(id).onchange = sum);
  $('#ex-go').onclick = () => {
    let f = $('#ex-from').value, t = $('#ex-to').value;
    if (f > t) [f, t] = [t, f];
    const csv = exportCSV(a, exportRows(a, f, t, $('#ex-kind').value), $('#ex-items').checked);
    saveFile(`${name.replace(/[\\/:*?"<>|]/g, '_')}_${f.replace(/-/g, '')}-${t.replace(/-/g, '')}.csv`, csv, 'text/csv');
  };
  sum();
}
/** 區間內的明細（含每筆後的帳戶餘額，用全部紀錄依序累計） */
function exportRows(a, from, to, kind) {
  if (from > to) [from, to] = [to, from];
  const all = S.txs.filter(t => t.account === a.name || t.toAccount === a.name)
    .sort((x, y) => x.date.localeCompare(y.date) || String(x.createdAt || '').localeCompare(String(y.createdAt || '')));
  let bal = Number(a.initial) || 0;
  const out = [];
  all.forEach(t => {
    const d = accDelta(t, a.name); bal += d;
    if (t.date < from || t.date > to) return;
    if (kind && kind !== '全部' && t.type !== kind) return;
    out.push({ t, delta: Math.round(d * 100) / 100, bal: Math.round(bal * 100) / 100 });
  });
  return out;
}
function exportCSV(a, rows, withItems) {
  const twd = wantsTwd(a) && a.currency === 'JPY';
  const q = v => { const x = v == null ? '' : String(v); return /[",\r\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
  const head = ['日期', '類型', '分類', '子分類', '店家', '備註', `金額（${a.currency === 'TWD' ? '台幣' : '日圓'}）`, '帳戶餘額', '對方帳戶', '原幣', '原幣金額',
    ...(twd ? ['台幣換算'] : []), '分期', '出差', '計入日常', '來源'];
  if (withItems) head.push('品名', '數量', '品項小計', '品項分類');
  const lines = [head];
  rows.forEach(({ t, delta, bal }) => {
    const other = t.type === '振替' ? (t.account === a.name ? t.toAccount : t.account) : '';
    const base = [t.date, t.type, t.category, t.sub || '', t.store || '', t.note || '', delta, bal, other, t.currency, t.original,
      ...(twd ? [Number(t.twd) > 0 ? (delta < 0 ? -t.twd : t.twd) : ''] : []), instN(t) ? instN(t) + ' 期' : '', t.trip ? '是' : '', t.type === '振替' ? '' : (isExcluded(t) ? '否' : '是'), t.source || '手動'];
    if (withItems && t.items && t.items.length) t.items.forEach((it, i) => lines.push((i === 0 ? base : base.map(() => '')).concat([it.name_zh || it.name || '', it.qty || 1, it.subtotal, it.category || ''])));
    else lines.push(withItems ? base.concat(['', '', '', '']) : base);
  });
  return '\ufeff' + lines.map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
}
/** 存檔：手機用分享選單（可存到「檔案」），電腦直接下載 */
async function saveFile(name, text, type) {
  const blob = new Blob([text], { type: type + ';charset=utf-8' });
  try {
    const file = new File([blob], name, { type });
    if (isTouch() && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const url = URL.createObjectURL(blob);
  const el = document.createElement('a'); el.href = url; el.download = name; document.body.appendChild(el); el.click(); el.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast('✓ 已匯出 ' + name, 2500);
}

// ---------- 信用卡明細比對 ----------
function startReconcile(account) {
  S.recTarget = account || null;
  $('#f-stmt').click();
}
const DATE_RE = /^(\d{2,4})[\/\-.年](\d{1,2})[\/\-.月](\d{1,2})|^(\d{1,2})[\/\-.月](\d{1,2})日?$/;
function parseDateAny(v) {
  v = nk(v); const m = v.match(DATE_RE); if (!m) return null;
  const t = today();
  if (m[1]) { let y = Number(m[1]); if (y < 100) y += 2000; return y + '-' + pad(m[2]) + '-' + pad(m[3]); }
  let out = t.slice(0, 4) + '-' + pad(m[4]) + '-' + pad(m[5]);
  if (out > t) out = (Number(t.slice(0, 4)) - 1) + out.slice(4);
  return out;
}
const numAny = v => { const x = nk(v).replace(/[,¥円\s]/g, '').replace(/^\((.*)\)$/, '-$1'); return /^-?\d+(\.\d+)?$/.test(x) ? Number(x) : null; };
/** 常見日本信用卡 CSV（楽天カード、Vpass、PayPayカード、エポス…）→ 統一格式；看不懂就回傳 null */
function parseStatementCSV(text) {
  const rows = parseCSV(text).map(r => r.map(nk));
  if (!rows.length) return null;
  let hi = rows.findIndex(r => r.some(c => /利用日|ご利用日|日付|取引日|^date/i.test(c)) && r.some(c => /金額|amount/i.test(c)));
  let di, ai, si;
  if (hi >= 0) {
    const h = rows[hi];
    di = h.findIndex(c => /利用日|ご利用日|日付|取引日|^date/i.test(c));
    for (const re of [/^利用金額|^ご利用金額/, /支払総額|お支払金額|支払金額/, /請求金額/, /金額|amount/i]) { ai = h.findIndex(c => re.test(c)); if (ai >= 0) break; }
    si = h.findIndex(c => /利用店名|ご利用店名|加盟店|利用先|内容|摘要|店名|description|merchant/i.test(c));
  } else {
    const data = rows.filter(r => r.length >= 3 && r.some(c => DATE_RE.test(c)));
    if (data.length < 1) return null;
    const ncol = Math.max(...data.map(r => r.length));
    const ratio = f => Array.from({ length: ncol }, (_, i) => data.filter(r => r[i] != null && f(r[i])).length / data.length);
    const dr = ratio(c => DATE_RE.test(c)); di = dr.indexOf(Math.max(...dr));
    const nr = ratio(c => numAny(c) != null && Math.abs(numAny(c)) >= 1);
    ai = nr.findIndex((v, i) => i !== di && v > 0.6);
    const tr = ratio(c => c && numAny(c) == null && !DATE_RE.test(c));
    si = tr.indexOf(Math.max(...tr));
  }
  if (di < 0 || ai < 0) return null;
  const out = [];
  rows.slice(hi + 1).forEach(r => {
    const d = parseDateAny(r[di] || ''), a = numAny(r[ai] || '');
    if (!d || a == null || a === 0) return;
    out.push({ date: d, desc: (si >= 0 ? r[si] : '') || '', amount: Math.abs(a), direction: a < 0 ? 'in' : 'out', kind: a < 0 ? 'refund' : 'purchase', category: '' });
  });
  return out.length ? out : null;
}
/** 交通系 IC 卡匯出的 CSV（Kitaca、SAPICA、Suica…：連番,日付,出金,入金,残高,乗車駅名…,処理種別）→ 不用 AI，直接轉成匯入格式 */
function parseICCsv(text) {
  const rows = parseCSV(text).map(r => r.map(nk));
  const hi = rows.findIndex(r => r.includes('処理種別') && r.some(c => /^出金/.test(c)) && r.some(c => /^入金/.test(c)));
  if (hi < 0) return null;
  const h = rows[hi], col = re => h.findIndex(c => re.test(c));
  const I = { date: col(/^日付|^利用日/), out: col(/^出金/), inn: col(/^入金/), bal: col(/^残高/), kind: col(/^処理種別/), memo: col(/^メモ/), card: col(/カード識別子|カードID/),
    inSt: col(/^乗車駅名|^入場駅/), inLine: col(/^乗車駅の路線/), inCo: col(/^乗車駅の社名/), outSt: col(/^降車駅名|^出場駅/), outLine: col(/^降車駅の路線/) };
  if (I.date < 0) return null;
  const out = []; let card = '';
  rows.slice(hi + 1).forEach(r => {
    const date = parseDateAny(r[I.date] || ''); if (!date) return;
    const o = numAny(r[I.out] || '') || 0, n = numAny(r[I.inn] || '') || 0;
    const amount = o || n; if (!amount) return;           // 0 円（同站進出等）略過
    const ty = r[I.kind] || '', memo = I.memo >= 0 ? r[I.memo] || '' : '';
    if (I.card >= 0 && r[I.card]) card = r[I.card];
    const g = k => (I[k] >= 0 ? r[I[k]] || '' : '');
    let kind, desc, category;
    if (/チャージ|入金/.test(ty) && n) { kind = 'charge'; desc = ty; category = ''; }
    else if (/払戻|払い戻|返金|取消/.test(ty) || (n && !o)) { kind = 'refund'; desc = ty || '払戻'; category = '退款'; }
    else if (/物販|購入|ショッピング/.test(ty)) { kind = 'purchase'; desc = memo || g('inSt') || '物販'; category = '餐飲'; }
    else if (/バス/.test(ty)) { kind = 'transit'; desc = `バス ${[g('inSt'), g('outSt')].filter(Boolean).join(' → ')}`.trim(); category = '交通'; }
    else if (/運賃|乗車|電車|地下鉄|定期/.test(ty) || g('inSt')) {
      kind = 'transit'; category = '交通';
      const a = g('inSt'), b = g('outSt');
      desc = a && b ? `${a} → ${b}` : (a || b || ty || '電車');
      const lines = [...new Set([g('inLine'), g('outLine')].filter(Boolean))].join('・');
      if (lines && a && b) desc += `（${lines}）`;
    } else { kind = 'other'; desc = memo || ty || '其他'; category = '其他'; }
    out.push({ date, desc, amount, direction: kind === 'charge' || kind === 'refund' ? 'in' : 'out', kind, category, balance: numAny(r[I.bal] || '') });
  });
  return out.length ? { rows: out, card } : null;
}
/** 從檔名猜是哪張 IC 卡（例：Kitaca.csv → 帳戶「Kitaca」） */
function icAccountFromName(fname) {
  const f = nk(fname).toLowerCase();
  const accs = visibleAccounts();
  const tok = a => nk(a.name).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(x => x.length >= 4 && !/^(card|mobile|jre|id)$/.test(x));
  const hit = accs.find(a => tok(a).some(t => f.includes(t)));
  if (hit) return hit.name;
  const IC = ['kitaca', 'sapica', 'suica', 'pasmo', 'icoca', 'manaca', 'toica', 'nimoca', 'sugoca', 'hayakaken', 'pitapa', 'ecomyca', 'odeca', 'pasca'];
  const k = IC.find(x => f.includes(x));
  return k ? ((accs.find(a => nk(a.name).toLowerCase().includes(k)) || {}).name || '') : '';
}
/** 讀 PDF 的文字（pdf.js 只在需要時才載入，離線用過一次後也能用） */
async function pdfTextRows(f, password) {
  const lib = await import(new URL('pdf.min.mjs', document.baseURI).href);
  lib.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', location.href).href;
  const doc = await lib.getDocument(Object.assign({ data: new Uint8Array(await f.arrayBuffer()) }, password ? { password } : {})).promise;
  const out = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    const by = {};
    tc.items.forEach(i => { const s2 = (i.str || '').trim(); if (!s2) return; const y = Math.round(i.transform[5] * 2) / 2; (by[y] = by[y] || []).push([i.transform[4], s2, Math.abs(i.transform[3]) || i.height || 8]); });
    Object.keys(by).map(Number).sort((a, b) => b - a).forEach(y => {
      const it = by[y].sort((a, b) => a[0] - b[0]);
      // 每一行：文字陣列，另外帶位置（y、字高、每個字串的 x、第幾頁）
      const line = it.map(x => x[1]); line.y = y; line.h = Math.max(...it.map(x => x[2])); line.xs = it.map(x => x[0]); line.page = p;
      out.push(line);
    });
  }
  return out;
}
/** 有密碼的 PDF（台灣的電子帳單通常用身分證字號）：問一次密碼，可以選擇記在這台裝置 */
/** 記住的 PDF 密碼（只存在這台裝置）：每家銀行的帳單密碼可能不同，所以存成一組清單，開檔時一個一個試 */
function pdfPwList() {
  let v = ''; try { v = localStorage.getItem('kakeibo-pdfpw') || ''; } catch (e) {}
  if (!v) return [];
  try { const a = JSON.parse(v); if (Array.isArray(a)) return a.filter(Boolean); } catch (e) {}
  return [v];   // 舊版只存一組
}
function pdfPwSave(list) { try { if (list.length) localStorage.setItem('kakeibo-pdfpw', JSON.stringify(list.slice(0, 10))); else localStorage.removeItem('kakeibo-pdfpw'); } catch (e) {} }
async function pdfRowsWithPw(f) {
  // 1) 沒密碼 2) 記住的每一組 3) 問使用者
  const saved = pdfPwList();
  for (const pw of [undefined, ...saved]) {
    try { return await pdfTextRows(f, pw); }
    catch (e) { if (!e || e.name !== 'PasswordException') throw e; }
  }
  for (let tried = 0; tried < 3; tried++) {
    busy(false);
    const pw = await askText(tried ? '密碼不對，請再輸入一次：' : `這個 PDF 有密碼${saved.length ? `（記住的 ${saved.length} 組都不對）` : ''}，請輸入這份帳單的密碼：\n台灣的信用卡帳單常見是身分證字號、生日或身分證後幾碼，各家銀行不同。`) || '';
    if (!pw) return null;
    busy(true, '讀取 PDF…');
    try {
      const rows = await pdfTextRows(f, pw);
      if (!saved.includes(pw) && await askConfirm('要在這台裝置記住這個密碼嗎？之後開其他帳單會自動試。（只存在這台裝置，不會上傳）')) pdfPwSave([pw, ...saved]);
      return rows;
    } catch (e) { if (!e || e.name !== 'PasswordException') throw e; }
  }
  toast('密碼不對，沒有開啟這份 PDF', 3000);
  return null;
}
/** 台灣信用卡電子帳單（台新 Richart、國泰世華）PDF → 明細列（不用 AI）
 *  每一列從右邊往左讀：折算日 → 外幣金額 → 幣別 → 消費地 → 卡號末四碼／折算日（4 位數）→ 新臺幣金額，剩下的是消費明細 */
/** 把 PDF 切碎的字串接回去：中文字之間不加空格，英數之間加一個空格 */
function joinTok(arr) {
  const cjk = c => /[\u2e80-\u9fff\uff00-\uffef（）]/.test(c || '');
  return arr.reduce((acc, x) => !acc ? x : acc + (cjk(acc.slice(-1)) || cjk(x[0]) ? '' : ' ') + x, '');
}
function parseTwCard(lines, fname) {
  // 康熙部首（⾏⽇⾦…）等相容字先轉成一般中文字
  lines = lines.map(l => { const n = l.map(x => nk(x)); n.y = l.y; n.h = l.h; n.xs = l.xs; n.page = l.page; return n; });
  const all = lines.map(l => joinTok(l)).join('\n');
  if (!/新[臺台]幣/.test(all) || !/消費|交易/.test(all)) return null;
  const bank = /台新|richart/i.test(all) ? '台新 Richart' : /國泰世華|cathay/i.test(all) ? '國泰世華' : /玉山/.test(all) ? '玉山' : /中國信託|中信/.test(all) ? '中國信託' : '';
  // 帳單年月：檔名「_11511」或內文「115/12/02」
  let sy = 0, sm = 0;
  const fm = String(fname || '').match(/(1[0-9]{2})(0[1-9]|1[0-2])(?!\d)/);
  if (fm) { sy = Number(fm[1]) + 1911; sm = Number(fm[2]); }
  else { const tm = all.match(/(1[0-9]{2})\/(\d{1,2})\/\d{1,2}/g) || []; const last = tm.map(x => x.split('/').map(Number)).sort((a, b) => (b[0] * 100 + b[1]) - (a[0] * 100 + a[1]))[0]; if (last) { sy = last[0] + 1911; sm = last[1]; } }
  if (!sy) { sy = Number(today().slice(0, 4)); sm = Number(today().slice(5, 7)); }
  const roc = /^(\d{2,3})\/(\d{1,2})\/(\d{1,2})$/, md = /^(\d{1,2})\/(\d{1,2})$/;
  const toDate = x => {
    let m = x.match(roc); if (m) return `${Number(m[1]) + 1911}-${pad(m[2])}-${pad(m[3])}`;
    m = x.match(md); if (!m) return '';
    const mo = Number(m[1]); const y = mo > sm + 1 ? sy - 1 : sy;
    return `${y}-${pad(mo)}-${pad(m[2])}`;
  };
  const isDate = x => roc.test(x) || md.test(x);
  // 交易列：第一個字是日期，後面至少還有金額
  const tx = [];
  lines.forEach((l, i) => {
    if (!l.length || !isDate(l[0]) || l.length < 3) return;
    let k = 1; if (isDate(l[1])) k = 2;
    const rest = l.slice(k);
    if (!rest.some(x => /^-?[\d,]+$/.test(x))) return;
    tx.push({ i, line: l, k, desc: [], above: [], below: [] });
  });
  if (!tx.length) return null;
  // 消費明細欄的起點：交易列裡不是數字的第一個字串的位置（取中位數）
  const xs = tx.filter(t => t.line[t.k] && !/^-?[\d,.]+$/.test(t.line[t.k])).map(t => t.line.xs[t.k]).filter(x => x != null).sort((a, b) => a - b);
  const descX = xs.length ? xs[Math.floor(xs.length / 2)] : 0;
  // 消費明細換行的部分：同一頁、起點對齊消費明細欄、離交易列不到一個字高
  lines.forEach((l, i) => {
    if (!l.length || isDate(l[0]) || !l.xs || Math.abs(l.xs[0] - descX) > 12) return;
    let best = null, bd = 1e9;
    tx.forEach(t => { if (t.line.page !== l.page) return; const d = Math.abs(t.line.y - l.y); if (d < bd) { bd = d; best = t; } });
    if (!best || bd > Math.max(best.line.h, l.h) * 1.05) return;
    (l.y > best.line.y ? best.above : best.below).push(joinTok(l));
  });
  const rows = [];
  tx.forEach(t => {
    const T = t.line.slice(t.k);
    let fxDate = '', fx = 0, cur = '', place = '', twd = null;
    if (T.length > 2 && md.test(T[T.length - 1])) fxDate = T.pop();
    if (T.length > 1 && /^[\d,]+\.\d{1,2}$/.test(T[T.length - 1])) fx = Number(T.pop().replace(/,/g, ''));
    if (T.length > 1 && /^[A-Z]{3}$/.test(T[T.length - 1])) cur = T.pop();
    if (T.length > 1 && /^[A-Z]{2}$/.test(T[T.length - 1])) place = T.pop();
    while (T.length > 1 && /^\d{4}$/.test(T[T.length - 1])) T.pop();
    if (T.length && /^-?[\d,]+$/.test(T[T.length - 1])) twd = Number(T.pop().replace(/,/g, ''));
    if (twd == null) return;
    const desc = joinTok([...t.above, joinTok(T), ...t.below].filter(Boolean)).replace(/\s+/g, ' ').replace(/-\s+(?=\d)/g, '-').trim();
    if (!desc) return;
    // 繳款（自動扣繳、轉帳繳卡費）不是消費，略過
    if (twd < 0 && /扣繳|扣款|繳款|轉帳|自動/.test(desc)) return;
    const fee = /手續費|服務費/.test(desc);
    // 分期付款用入帳日（這一期實際入帳的日子），其他用消費日
    const row = { date: toDate(/分期/.test(desc) && t.k === 2 ? t.line[1] : t.line[0]), desc, amount: Math.abs(twd), direction: twd < 0 ? 'in' : 'out', kind: twd < 0 ? 'refund' : 'purchase', category: fee ? '其他' : '' };
    if (fx > 0 && cur && cur !== 'TWD') { row.foreignAmount = fx; row.foreignCurrency = cur; }
    if (place) row.place = place;
    if (row.date) rows.push(row);
  });
  return rows.length ? { rows, bank } : null;
}
/** モバイルSuica「残高ご利用明細」PDF → 匯入格式（不用 AI） */
function parseMobileSuica(lines) {
  const all = lines.map(l => l.join(' ')).join('\n');
  if (!/Suica|ＳＵＩＣＡ|Ｓｕｉｃａ/i.test(all) || !/残高/.test(all)) return null;
  const pm = all.match(/(20\d{2})\/(\d{1,2})\/(\d{1,2})/);
  const printY = pm ? Number(pm[1]) : Number(today().slice(0, 4)), printM = pm ? Number(pm[2]) : Number(today().slice(5, 7));
  const cm = nk(all).match(/[A-Z]{2}\*+\s*\*+\s*\*+\s*(\d{4})/);
  const raw = [];
  lines.forEach(l => {
    const t = l.map(nk);
    if (t.length < 4 || !/^\d{1,2}$/.test(t[0]) || !/^\d{1,2}$/.test(t[1])) return;
    const bi = t.findIndex(x => /^[\\¥￥][\d,]+$/.test(x)); if (bi < 3) return;
    const am = t.slice(bi + 1).find(x => /^[+-][\d,]+$/.test(x));
    const mid = t.slice(3, bi), oi = mid.indexOf('出');
    raw.push({ m: Number(t[0]), d: Number(t[1]), ty: t[2], st1: oi >= 0 ? mid.slice(0, oi).join(' ') : mid.join(' '), ty2: oi >= 0 ? '出' : '', st2: oi >= 0 ? mid.slice(oi + 1).join(' ') : '',
      bal: Number(t[bi].replace(/[^\d]/g, '')), amt: am ? Number(am.replace(/[,+]/g, '')) : 0 });
  });
  if (!raw.length) return null;
  // 年份：明細只有月日，從列印日往回推（月份變大就是前一年）
  let y = printY, bound = printM;
  for (let i = raw.length - 1; i >= 0; i--) { if (raw[i].m > bound) y--; bound = raw[i].m; raw[i].date = `${y}-${pad(raw[i].m)}-${pad(raw[i].d)}`; }
  const clean = x => (x || '').replace(/^[A-Z]{2}(?=[^\x00-\x7F])/, '').replace(/^地\)_?/, '地下鉄').trim();
  const rows = [];
  raw.forEach(r => {
    if (!r.amt || /^繰/.test(r.ty)) return;
    const amount = Math.abs(r.amt), inn = r.amt > 0;
    let kind, desc, category = '', srcHint = '';
    if (inn && /カード|クレジット|オート|モバイル|VIEW|ビュー/.test(r.ty + r.st1)) { kind = 'charge'; desc = 'チャージ（' + (r.ty === 'カード' ? 'クレジットカード' : r.ty) + '）'; srcHint = 'card'; }
    else if (inn && /現金|入金/.test(r.ty)) { kind = 'charge'; desc = 'チャージ（現金）'; srcHint = 'cash'; }
    else if (inn) { kind = 'refund'; desc = [r.ty, clean(r.st1)].filter(Boolean).join(' ') || '払戻'; category = '退款'; }
    else if (/バス/.test(r.ty)) { kind = 'transit'; desc = ('バス ' + (r.st1 || '')).trim(); category = '交通'; }
    else if (/物販|購入/.test(r.ty)) { kind = 'purchase'; desc = '物販' + (r.st1 ? ' ' + r.st1 : ''); category = '餐飲'; }
    else if (r.st1 || r.st2 || /^[入出定精窓]/.test(r.ty)) { kind = 'transit'; const a = clean(r.st1), b = clean(r.st2); desc = a && b ? `${a} → ${b}` : (a || b || r.ty); category = '交通'; }
    else { kind = 'other'; desc = r.ty || '其他'; category = '其他'; }
    rows.push({ date: r.date, desc, amount, direction: kind === 'charge' || kind === 'refund' ? 'in' : 'out', kind, category, balance: r.bal, srcHint });
  });
  return rows.length ? { rows: rows.reverse(), card: cm ? 'MS' + cm[1] : 'mobilesuica' } : null;
}
/** 對帳不用 AI（預設開）：讀檔、分類、對帳都在手機上做；只有截圖或讀不懂的檔案才問要不要交給 AI */
const recNoAI = () => S.prefs.recNoAI !== false;
/** 日本信用卡 PDF 明細（楽天、三井住友、JCB、イオン、エポス…）→ 明細列（不用 AI）
 *  每一列：利用日 → 利用店名（到「本人／家族／1回／分割」或第一個金額為止）→ 第一個金額＝利用金額 */
function parseJpCard(lines) {
  const L = lines.map(l => l.map(x => nk(x)).filter(Boolean));
  const all = L.map(l => l.join(' ')).join('\n');
  if (/新[臺台]幣/.test(all)) return null;
  // 帳單年月：取文中最晚的「YYYY年M月」或 YYYY/MM/DD，推算只有月日的年份
  const ys = [...all.matchAll(/(20\d{2})[年\/.\-](\d{1,2})/g)].map(m => Number(m[1]) * 100 + Number(m[2])).filter(v => v % 100 >= 1 && v % 100 <= 12).sort((a, b) => b - a);
  const sy = ys.length ? Math.floor(ys[0] / 100) : Number(today().slice(0, 4)), sm = ys.length ? ys[0] % 100 : Number(today().slice(5, 7));
  const dFull = /^(20\d{2}|\d{2})[\/.\-年](\d{1,2})[\/.\-月](\d{1,2})日?$/, dMD = /^(\d{1,2})[\/月](\d{1,2})日?$/;
  const toDate = x => {
    let m = x.match(dFull); if (m) { let y = Number(m[1]); if (y < 100) y += 2000; return `${y}-${pad(m[2])}-${pad(m[3])}`; }
    m = x.match(dMD); if (!m || Number(m[1]) > 12 || Number(m[2]) > 31) return '';
    const mo = Number(m[1]); return `${mo > sm ? sy - 1 : sy}-${pad(mo)}-${pad(m[2])}`;
  };
  const amt = x => { const s = x.replace(/[¥￥\\円\s]/g, ''); if (!/^[-−△▲]?[\d,]+$/.test(s) || !/\d/.test(s)) return null; const v = Number(s.replace(/[^\d]/g, '')); return /^[-−△▲]/.test(s) ? -v : v; };
  const stop = /^(本人|家族|ご本人|ご家族|1回|１回|1回払い|1回払|一括|分割|リボ|ボーナス|ボーナス一括|\d+回|\d+回払い|ショッピング|キャッシング|新規|今回|当月)$/;
  const skip = /合計|小計|お支払|ご請求|請求額|前回|繰越|残高|お支払い金額|振替日|引落|お引落|ポイント|締切|締め日|利用可能|ご利用枠|会員番号|カード番号/;
  const rows = [];
  L.forEach(l => {
    if (l.length < 3) return;
    let k = 0, date = '';
    // 「2026」「11」「03」被切開的情況：先把開頭接回一個日期字串
    const head = [l[0], l[0] + (l[1] || ''), l.slice(0, 3).join('/')];
    for (let i = 0; i < head.length; i++) { const d = toDate(head[i].replace(/\/+/g, '/')); if (d) { date = d; k = i === 0 ? 1 : i === 1 ? 2 : 3; break; } }
    if (!date) return;
    if (l[k] && toDate(l[k])) k++;                 // 有些明細有兩個日期（利用日＋計上日）
    const desc = [];
    let a = null, j = k;
    for (; j < l.length; j++) {
      const v = amt(l[j]);
      if (v != null && (desc.length || j > k)) { a = v; break; }
      if (stop.test(l[j])) { const n = l.slice(j + 1).map(amt).find(x => x != null); if (n != null) a = n; break; }
      desc.push(l[j]);
    }
    const d = joinTok(desc).replace(/\s+/g, ' ').trim();
    if (a == null || !a || !d || skip.test(d) || /^[\d,\s]+$/.test(d)) return;
    const refund = a < 0 || /返品|取消|取り消し|キャンセル|返金/.test(d);
    rows.push({ date, desc: d, amount: Math.abs(a), direction: refund ? 'in' : 'out', kind: refund ? 'refund' : 'purchase', category: refund ? '退款' : (/年会費|手数料/.test(d) ? '其他' : '') });
  });
  return rows.length >= 1 ? { rows } : null;
}
/** 分類不用 AI：記過的店家 → 以前相似店名最常用的分類 → 關鍵字規則（只用你現有的分類名稱） */
const CAT_RULES = [
  [/セブン|ローソン|ファミリーマート|ファミマ|ミニストップ|デイリーヤマザキ|ニューデイズ|newdays|7-eleven|seven|lawson|familymart/i, ['餐飲', '食費', '飲食']],
  [/マクドナルド|吉野家|松屋|すき家|スターバックス|ドトール|タリーズ|サイゼリヤ|ガスト|モス|ケンタッキー|コメダ|レストラン|食堂|カフェ|居酒屋|ラーメン|寿司|焼肉|ubereats|uber eats|出前館|starbucks|mcdonald/i, ['餐飲', '食費', '飲食']],
  [/イオン|aeon|西友|イトーヨーカドー|ライフ|サミット|マルエツ|業務スーパー|オーケー|成城石井|スーパー|まいばすけっと|コストコ|costco/i, ['食材/超市', '餐飲', '食費', '日用品']],
  [/\bjr|鉄道|メトロ|地下鉄|バス|タクシー|\bgo\b|suica|pasmo|icoca|\betc\b|高速|ネクスコ|nexco|航空|\bana\b|\bjal\b|peach|ジェットスター/i, ['交通', '交通費']],
  [/eneos|エネオス|出光|apollo|コスモ石油|シェル|ガソリン|駐車|パーキング|タイムズ/i, ['汽車', '車', '交通']],
  [/ドラッグ|マツモトキヨシ|マツキヨ|ウエルシア|スギ薬局|ツルハ|サンドラッグ|ココカラ|クリエイト|病院|クリニック|歯科|薬局/i, ['醫療保健', '醫療', '日用品']],
  [/ニトリ|ヤマダ電機|ビックカメラ|ヨドバシ|ケーズデンキ|エディオン|ikea/i, ['家具家電', '日用品']],
  [/ダイソー|セリア|無印|ロフト|ハンズ|ホームセンター|カインズ|コーナン|ドンキ|ドン・キホーテ/i, ['日用品', '購物']],
  [/amazon|アマゾン|楽天市場|yahoo|ヤフー|メルカリ|zozo/i, ['購物', '日用品', 'ショッピング']],
  [/ユニクロ|uniqlo|\bgu\b|zara|h&m|しまむら|無印良品|美容院|ヘアサロン/i, ['服飾美容', '服飾', '購物']],
  [/netflix|spotify|apple\.com|itunes|google|youtube|disney|amazon prime|プライム|hulu|u-next|dazn|nintendo|playstation|steam/i, ['訂閱服務', '娛樂', '訂閱', '通訊']],
  [/ドコモ|docomo|\bau\b|ソフトバンク|softbank|楽天モバイル|ahamo|povo|linemo|ワイモバイル|\buq\b|nuro|光回線|プロバイダ/i, ['通訊', '電話', '網路']],
  [/電力|でんき|電気|東京ガス|大阪ガス|ガス|水道/i, ['水電瓦斯', '水電', '光熱費', '居住']],
  [/ホテル|旅館|じゃらん|楽天トラベル|booking|agoda|airbnb|expedia/i, ['旅行', '旅遊', '娛樂']],
  [/映画|toho|イオンシネマ|カラオケ|ボウリング/i, ['娛樂']],
  [/全家|7-11|統一超商|萊爾富|ok超商|全聯|家樂福|美廉社/i, ['食材/超市', '餐飲', '日用品']],
  [/高鐵|台鐵|捷運|悠遊卡|一卡通|uber|計程車|中油|台塑/i, ['交通', '汽車']],
];
function guessCatLocal(desc) {
  const preferred = management.category(desc); if (preferred) return preferred;
  const k = nk(desc).toLowerCase();
  const names = cats('支出').map(c => c.name);
  const st = (S.meta.stores || []).find(x => x.category && nk(x.name).toLowerCase() === k);
  if (st && names.includes(st.category)) return st.category;
  const cnt = {};
  S.txs.forEach(t => { if (t.type === '支出' && t.store && t.category && simi(t.store, desc) >= 0.7) cnt[t.category] = (cnt[t.category] || 0) + 1; });
  const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  if (best && names.includes(best[0])) return best[0];
  for (const [re, cs] of CAT_RULES) if (re.test(k)) { const hit = cs.find(c => names.includes(c)); if (hit) return hit; }
  return '';
}
async function onStatementFile(f) {
  const isPdfF = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  if (isPdfF) {
    // モバイルSuica 履歷、台灣信用卡電子帳單：本機直接讀，不用 AI
    let ms = null, tw = null, jp = null;
    try {
      busy(true, '讀取 PDF…');
      const L = await pdfRowsWithPw(f);
      if (L) { ms = parseMobileSuica(L); if (!ms) tw = parseTwCard(L, f.name); if (!ms && !tw) jp = parseJpCard(L); }
      else { busy(false); return; }
    } catch (e) { console.warn(e); } finally { busy(false); }
    if (tw) {
      // 先用記過的店家猜分類
      const storeCat = {}; (S.meta.stores || []).forEach(x => { if (x.category) storeCat[nk(x.name).toLowerCase()] = x.category; });
      tw.rows.forEach(r => { if (!r.category) r.category = management.category(r.desc) || storeCat[nk(r.desc).toLowerCase()] || guessCatLocal(r.desc); });
      const key = tw.bank.slice(0, 2);
      const sug = visibleAccounts().filter(a => a.type !== '貸款' && accRegion(a) === 'tw').find(a => key && (nk(a.name).includes(key) || (key === '台新' && /richart/i.test(a.name)) || (key === '國泰' && /cathay|cube/i.test(a.name))));
      openReconcile(tw.rows, { accountName: tw.bank, currency: 'TWD', suggestedAccount: sug ? sug.name : '', fromLabel: 'PDF' });
      return;
    }
    if (jp) {
      jp.rows.forEach(r => { if (!r.category) r.category = guessCatLocal(r.desc); });
      openReconcile(jp.rows, { accountName: '', currency: 'JPY', suggestedAccount: '', fromLabel: 'PDF' });
      return;
    }
    if (ms) {
      const remembered = (S.prefs.icMap || {})[ms.card];
      const guess = (visibleAccounts().find(a => /suica/i.test(nk(a.name))) || {}).name || '';
      S.batchTarget = [S.recTarget, remembered, guess].find(x => x && accMap()[x]) || null;
      S.recTarget = null;
      openBatch({ docType: 'list', listType: 'ic_card', accountName: 'モバイルSuica', suggestedAccount: S.batchTarget || '', transactions: ms.rows, idm: ms.card, fromCSV: true, fromLabel: 'PDF' });
      return;
    }
  }
  const isCsv = /\.csv$|\.txt$/i.test(f.name) || /csv|text\/plain/.test(f.type);
  if (isCsv) {
    // 交通系 IC 卡 CSV：本機直接解析，不經過 AI，離線也能用
    try {
      const ic = parseICCsv(await readTextAuto(f));
      if (ic) {
        const remembered = ic.card ? (S.prefs.icMap || {})[ic.card] : '';
        const guess = icAccountFromName(f.name);
        S.batchTarget = [S.recTarget, remembered, guess].find(x => x && accMap()[x]) || null;
        S.recTarget = null;
        openBatch({ docType: 'list', listType: 'ic_card', accountName: guess || (f.name.replace(/\.[^.]+$/, '')), suggestedAccount: S.batchTarget || '', transactions: ic.rows, idm: ic.card || '', fromCSV: true });
        return;
      }
    } catch (e) {}
  }
  let csvLocal = null;
  if (isCsv) { try { csvLocal = parseStatementCSV(await readTextAuto(f)); } catch (e) {} }
  if (recNoAI() && !csvLocal) {
    const why = isCsv ? '這個 CSV 的格式讀不懂' : isPdfF ? '這份 PDF 在手機上讀不到明細（可能是掃描的圖片）' : '截圖需要 AI 才能讀';
    if (!await askConfirm(`${why}。要交給 AI 讀取嗎？\n\n不想用 AI 的話，建議到卡片公司網站下載 CSV 明細再匯入。`, { ok: '用 AI 讀取' })) return;
  }
  if (!csvLocal && !canOnline()) return toast(navigator.onLine ? '請先連線 Google 試算表' : '這個檔案需要網路才能讀取');
  let rows = null, info = { accountName: '', suggestedAccount: '' };
  busy(true, '讀取明細中…', isCsv ? '' : 'AI 辨識中，通常需要 10～30 秒', !isCsv);
  try {
    if (isCsv) {
      const text = await readTextAuto(f);
      rows = csvLocal || parseStatementCSV(text);
      if (!rows) { $('#busySub').textContent = '格式比較特別，交給 AI 讀取中…'; const r = await api('parseStatementText', { text }, 150000); rows = r.transactions; info = r; }
      const need = rows.filter(r => r.direction === 'out' && !r.category);
      // 先用記過的店家猜分類，猜不到的交給 AI
      const storeCat = {}; (S.meta.stores || []).forEach(x => { if (x.category) storeCat[nk(x.name).toLowerCase()] = x.category; });
      need.forEach(r => { const k = nk(r.desc).toLowerCase(); r.category = management.category(r.desc) || storeCat[k] || guessCatLocal(r.desc); });
      const rest = need.filter(r => !r.category);
      if (rest.length && !recNoAI() && canOnline()) { $('#busySub').textContent = `AI 分類中（${rest.length} 筆）…`; try { const c = await api('classify', { items: rest.map(r => ({ desc: r.desc })) }, 120000); rest.forEach((r, i) => r.category = c[i] || ''); } catch (e) {} }
    } else {
      const isPdf = f.type === 'application/pdf';
      const b64 = isPdf ? await readB64(f) : await compress(f, 2400, .9);
      const r = await api('analyzeReceipt', { image: b64, mimeType: isPdf ? 'application/pdf' : 'image/jpeg' }, 150000);
      if (r.docType !== 'list') throw new Error('這份檔案看起來是單筆收據，不是刷卡明細。請改用「AI 辨識」記帳');
      rows = r.transactions; info = r;
    }
    busy(false);
    if (!rows || !rows.length) return toast('讀不到任何交易', 4000);
    // 本機解析的 CSV 不知道幣別：在台灣區就當台幣明細
    if (!info.currency || (isCsv && !info.accountName && REG() === 'tw')) info.currency = REG() === 'tw' ? 'TWD' : (info.currency || 'JPY');
    openReconcile(rows, info);
  } catch (e) { busy(false); showAIError(e.message); }
}
function simi(a, b) {
  const g = x => { x = nk(x).toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); const set = new Set(); for (let i = 0; i < x.length - 1; i++) set.add(x.slice(i, i + 2)); return set; };
  const A = g(a), B = g(b); if (!A.size || !B.size) return 0;
  let n = 0; A.forEach(x => { if (B.has(x)) n++; });
  return n / Math.min(A.size, B.size);
}
const dayDiff = (a, b) => Math.abs((new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 864e5);
/** 比對：同帳戶、金額相同、日期差 3 天內 → 已記錄；日期相近且店名相似但金額不同 → 金額不同；其餘 → 漏記 */
/** 明細這一列要跟紀錄的哪個金額比：台幣明細上的日本消費（有日幣原始金額）比日幣；台幣消費比台幣；沒有外幣資訊的日幣紀錄比已換算的台幣 */
function recVal(t, r, cur) {
  if (cur !== 'TWD') return { v: t.jpy || t.original, target: r.amount };
  if (r.foreignAmount > 0 && (r.foreignCurrency || 'JPY') === 'JPY') return { v: t.currency === 'JPY' ? t.jpy : null, target: r.foreignAmount };
  if (t.currency === 'TWD') return { v: t.original, target: r.amount };
  // 台灣當地消費、手續費不會對到日幣紀錄
  const local = r.place === 'TW' || /手續費|服務費/.test(r.desc || '');
  // 沒有日幣原始金額的列：只有標明在日本消費（JP）的才用匯率估算去對日幣紀錄
  const jp = !local && (r.place === 'JP' || (!r.place && !r.foreignCurrency && !(S.rec && S.rec.info.fromLabel)));
  return { v: jp && Number(t.twd) > 0 ? Number(t.twd) : null, est: jp ? t.jpy / txRate(t) : null, target: r.amount };
}
function reconcile(rows, acc, cur) {
  cur = cur || 'JPY';
  const used = new Set();
  const cand = dir => S.txs.filter(t => dir === 'out'
    ? (t.account === acc && (t.type === '支出' || t.type === '振替'))
    : ((t.type === '收入' && t.account === acc) || (t.type === '振替' && t.toAccount === acc)));
  const C = { out: cand('out'), in: cand('in') };
  const txt = t => [t.store, t.note, t.sub, t.category, t.toAccount].join(' ');
  rows.forEach(r => { r.status = 'missing'; r.match = null; r.matches = null; });
  // AI 對帳或手動指定的配對優先
  rows.forEach(r => {
    if (!r._force) return;
    const ts = r._force.ids.map(id => S.txs.find(t => t.id === id)).filter(t => t && !used.has(t.id));
    if (!ts.length) { r._force = null; return; }
    ts.forEach(t => used.add(t.id)); r.status = r._force.near ? 'near' : 'match'; r.match = ts[0]; r.matches = ts;
  });
  // 先配對金額完全相同的（日期越近越優先），再找金額不同但店名相似的
  rows.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(r => {
    if (r.status !== 'missing') return;
    let best = null;
    C[r.direction].forEach(t => {
      const c = recVal(t, r, cur);
      if (used.has(t.id) || c.v == null || Math.abs(c.v - c.target) >= 1) return;
      const dd = dayDiff(t.date, r.date); if (dd > 3) return;
      const sc = dd - simi(r.desc, txt(t));
      if (!best || sc < best[0]) best = [sc, t];
    });
    if (best) { used.add(best[1].id); r.status = 'match'; r.match = best[1]; r.matches = [best[1]]; }
  });
  // 一筆明細＝好幾筆紀錄：房貸扣款＝本金（振替到貸款）＋利息（支出）、同一張收據拆成好幾個分類…
  rows.filter(r => r.status === 'missing').sort((a, b) => a.date.localeCompare(b.date)).forEach(r => {
    const pool = C[r.direction].filter(t => !used.has(t.id) && dayDiff(t.date, r.date) <= 3)
      .map(t => ({ t, c: recVal(t, r, cur) })).filter(x => x.c.v != null && x.c.v > 0 && x.c.v < x.c.target + 1)
      .sort((a, b) => dayDiff(a.t.date, r.date) - dayDiff(b.t.date, r.date)).slice(0, 14);
    if (pool.length < 2) return;
    const target = pool[0].c.target;
    let best = null;
    const score = set => {
      const d0 = set[0].t.date, sameDay = set.every(x => x.t.date === d0), grp = set[0].t.group && set.every(x => x.t.group === set[0].t.group);
      const loan = set.every(x => x.t.source === '貸款自動');
      return set.reduce((a, x) => a + dayDiff(x.t.date, r.date), 0) + set.length * .3 - (sameDay ? 1 : 0) - (grp || loan ? 2 : 0);
    };
    const dfs = (start, set, sum) => {
      if (set.length >= 2 && Math.abs(sum - target) < 1) { const sc = score(set); if (!best || sc < best[0]) best = [sc, set.slice()]; return; }
      if (set.length >= 4 || sum > target + 1) return;
      for (let i = start; i < pool.length; i++) { set.push(pool[i]); dfs(i + 1, set, sum + pool[i].c.v); set.pop(); }
    };
    dfs(0, [], 0);
    if (best) { const ts = best[1].map(x => x.t); ts.forEach(t => used.add(t.id)); r.status = 'match'; r.match = ts[0]; r.matches = ts; }
  });
  rows.filter(r => r.status === 'missing').forEach(r => {
    let best = null;
    C[r.direction].forEach(t => {
      if (used.has(t.id)) return;
      const dd = dayDiff(t.date, r.date); if (dd > 3) return;
      const sm = simi(r.desc, txt(t)), c = recVal(t, r, cur), amt = c.v != null ? c.v : (c.est || 0);
      const close = Math.abs(amt - c.target) / Math.max(c.target, 1) < 0.06; // 外幣匯率差
      if (sm < 0.5 && !close) return;
      const sc = dd - sm * 2;
      if (!best || sc < best[0]) best = [sc, t];
    });
    if (best) { used.add(best[1].id); r.status = 'near'; r.match = best[1]; r.matches = [best[1]]; }
  });
  const from = rows.reduce((a, r) => r.date < a ? r.date : a, '9999'), to = rows.reduce((a, r) => r.date > a ? r.date : a, '0000');
  const extras = C.out.concat(C.in).filter(t => !used.has(t.id) && t.date >= from && t.date <= to);
  // 紀錄有、明細沒有的裡面，看起來是重複的（同金額、日期差 1 天內，另一筆已對上明細或也在這裡）
  const matched = S.txs.filter(t => used.has(t.id));
  extras.forEach(t => {
    const v = t.jpy || t.original;
    const twin = matched.concat(extras).find(o => o.id !== t.id && o.type === t.type && Math.abs((o.jpy || o.original) - v) < 1 && dayDiff(o.date, t.date) <= 1 && (used.has(o.id) || o.id < t.id));
    t._dupOf = twin ? twin.id : '';
  });
  // 明細有餘額時：比對最後一天的餘額
  let bal = null;
  const withBal = rows.filter(r => r.balance != null && isFinite(r.balance)).sort((a, b) => a.date.localeCompare(b.date));
  const A = accMap()[acc];
  if (withBal.length && A && (A.currency || 'JPY') === cur) {
    const last = withBal[withBal.length - 1];
    bal = { date: last.date, stmt: Number(last.balance), app: balAt(acc, last.date) };
  }
  return { from, to, extras, bal };
}
/** 某個帳戶在某天結束時的餘額（帳戶本身的幣別） */
function balAt(acc, date) {
  const A = accMap()[acc]; let b = Number(A && A.initial) || 0;
  S.txs.forEach(t => {
    if (t.date > date) return;
    if (t.type === '支出' && t.account === acc) b -= amtIn(t, acc);
    if (t.type === '收入' && t.account === acc) b += amtIn(t, acc);
    if (t.type === '振替') { if (t.account === acc) b -= amtIn(t, acc); if (t.toAccount === acc) b += amtIn(t, acc, 'to'); }
  });
  return Math.round(b * 100) / 100;
}
const REC_MODES = [
  ['missing', '只補漏記的（建議）', '已記錄的略過，明細上有、紀錄裡沒有的補進去。'],
  ['fix', '補漏記＋修正金額', '另外把「金額不同」的紀錄改成明細上的金額（例如外幣刷卡的實際扣款）。'],
  ['all', '全部當新紀錄匯入', '不比對，明細上每一筆都新增（同一份明細重複匯入不會重複）。'],
  ['view', '只看比對結果', '不寫入任何資料，只用來對帳。'],
];
const REC_ACT = { add: '補進去', skip: '略過', fix: '更新金額', keep: '視為已記錄' };
function defaultAct(r, mode) {
  if (mode === 'view') return 'skip';
  if (mode === 'all') return 'add';
  if (r.status === 'match') return 'skip';
  // 台幣明細上的日本消費：補上實際扣的台幣（不會改日幣金額）
  if (r.status === 'near' && S.rec && S.rec.info.currency === 'TWD' && r.match && r.match.currency === 'JPY') return 'fix';
  if (r.status === 'near') return mode === 'fix' ? 'fix' : 'keep';
  return 'add';
}
function openReconcile(rows, info) {
  const cards = visibleAccounts().filter(a => (a.type === '信用卡' || a.type === '銀行') && (info.currency !== 'TWD' || accRegion(a) === 'tw'));
  // 沒指定帳戶時，自動選「對得上最多筆」的卡片（CSV 通常不寫卡片名稱）
  const score = name => { const tmp = rows.map(r => Object.assign({}, r)); reconcile(tmp, name, info.currency); return tmp.filter(r => r.status === 'match').length * 2 + tmp.filter(r => r.status === 'near').length; };
  let pick = S.recTarget && accMap()[S.recTarget] ? S.recTarget : info.suggestedAccount && accMap()[info.suggestedAccount] ? info.suggestedAccount : null;
  if (!pick) {
    const ranked = cards.map(a => [a.name, score(a.name)]).sort((x, y) => y[1] - x[1]);
    pick = ranked.length && ranked[0][1] > 0 ? ranked[0][0] : ((cards.find(a => a.type === '信用卡') || cards[0] || visibleAccounts()[0]) || {}).name;
  }
  S.rec = { rows, info, acc: pick, mode: 'missing', draftId: info.draftId || null };
  S.recTarget = null;
  rows.forEach(r => { r.act = null; });
  renderReconcile();
  // 自動對帳：程式對不上的，自動交給 AI 判斷（背景進行）
  const left = rows.filter(r => r.status !== 'match').length;
  if (left && canOnline() && !recNoAI()) setTimeout(() => { if (S.rec && S.rec.rows === rows && !S.rec.ai) $('#rc-ai') && $('#rc-ai').click(); }, 400);
}
function renderReconcile() {
  const R = S.rec, rows = R.rows;
  const CUR = R.info.currency === 'TWD' ? 'TWD' : 'JPY', RM = v => money(v, CUR);
  const res = reconcile(rows, R.acc, CUR);
  rows.forEach(r => { if (!r._touched) r.act = defaultAct(r, R.mode); });
  const cnt = st => rows.filter(r => r.status === st).length;
  const sum = rows.reduce((a, r) => a + (r.direction === 'out' ? r.amount : -r.amount), 0);
  const accOpt = visibleAccounts().map(a => `<option value="${esc(a.name)}" ${a.name === R.acc ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
  const ST = { match: [icon('okCircle'), '已記錄'], near: [icon('alert'), '金額不同'], missing: [icon('plusCircle'), '漏記'] };
  const rowHtml = (r, i) => {
    const m = r.match, acts = r.status === 'near' ? ['fix', 'keep', 'add', 'skip'] : r.status === 'match' ? ['skip', 'add'] : ['add', 'skip'];
    return `<div class="rec-row ${r.status}">
      <div class="rr-top"><span class="rr-st">${ST[r.status][0]}</span><div class="mid"><b>${esc(r.desc || '（無內容）')}</b><small>${fmtMD(r.date)}${r.direction === 'in' ? '・退款／入帳' : ''}${r.foreignAmount ? `・${money(r.foreignAmount, r.foreignCurrency || 'JPY')}` : ''}${r.matches && r.matches.length > 1 ? `・紀錄：${r.matches.map(x => `${esc(x.note || x.sub || x.store || x.category)} ${money(x.type === '振替' && x.account !== R.acc ? (x.toAmount || x.original) : x.original, x.currency)}`).join(' ＋ ')}（拆成 ${r.matches.length} 筆）` : m ? `・紀錄：${fmtMD(m.date)} ${esc(m.store || m.sub || m.category)} ${money(m.original, m.currency)}${m.currency === 'JPY' && CUR === 'TWD' ? '（日本消費，不會重複記）' : ''}` : ''}</small></div>
        <b class="num ${r.direction === 'in' ? 'inc' : ''}">${r.direction === 'in' ? '+' : ''}${RM(r.amount)}</b></div>
      <div class="rr-bot">${R.mode === 'view' ? `<span class="faint">${ST[r.status][1]}</span>` : `<select data-ra="${i}">${acts.map(a => `<option value="${a}" ${a === r.act ? 'selected' : ''}>${REC_ACT[a]}</option>`).join('')}</select>`}
        ${R.mode !== 'view' && r.act === 'add' ? `<select data-rc="${i}">${cats(r.direction === 'in' ? '收入' : '支出').map(c => `<option ${c.name === (r.category || (r.direction === 'in' ? '退款' : '')) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : ''}</div></div>`;
  };
  const sec = (st, title) => { const list = rows.map((r, i) => [r, i]).filter(([r]) => r.status === st); return list.length ? `<div class="set-h">${title}（${list.length}）</div><div class="form-group">${list.map(([r, i]) => rowHtml(r, i)).join('')}</div>` : ''; };
  const nAdd = rows.filter(r => r.act === 'add').length, nFix = rows.filter(r => r.act === 'fix').length;
  $('#acc-edit').classList.add('hidden');
  openSheet('acc', '對帳', `
    <div class="form-group" style="margin-top:6px"><div class="frow"><label>比對帳戶</label><select id="rc-acc">${accOpt}</select></div></div>
    <div class="card"><div class="faint" style="font-size:12.5px">${fmtMD(res.from)} – ${fmtMD(res.to)}・明細 ${rows.length} 筆・合計 ${RM(sum)}${CUR === 'TWD' ? '・台幣明細' : ''}${R.info.fromLabel ? '・直接讀取（沒用 AI）' : ''}</div>
      <div class="sum3" style="margin-top:10px"><div><small>已記錄</small><b class="num">${cnt('match')}</b></div><div><small>漏記</small><b class="num exp">${cnt('missing')}</b></div><div><small>金額不同</small><b class="num">${cnt('near')}</b></div></div></div>
    ${res.bal ? `<div class="rec-bal ${Math.abs(res.bal.stmt - res.bal.app) < 1 ? 'ok' : 'bad'}"><div><small>${fmtMD(res.bal.date)} 明細餘額</small><b class="num">${RM(res.bal.stmt)}</b></div><div><small>App 同日餘額</small><b class="num">${RM(res.bal.app)}</b></div><div><small>差額</small><b class="num">${Math.abs(res.bal.stmt - res.bal.app) < 1 ? '✓ 一致' : RM(res.bal.app - res.bal.stmt)}</b></div></div>` : ''}
    ${R.mode !== 'all' && (cnt('missing') + cnt('near') + res.extras.length) ? `<button class="btn sec rec-ai" id="rc-ai">${icon('sparkles')}AI 幫我對帳（剩下 ${cnt('missing') + cnt('near') + res.extras.length} 項）</button>${R.ai ? aiRecHtml(R) : ''}` : ''}
    <div class="set-h">處置方式</div>
    <div class="form-group">${REC_MODES.map(([k, t, d]) => `<label class="chk"><input type="radio" name="rc-mode" value="${k}" ${k === R.mode ? 'checked' : ''}><div class="mid"><b>${t}</b><small>${d}</small></div></label>`).join('')}</div>
    ${CUR === 'TWD' ? `<div class="hint" style="margin:0 6px 10px">在日本刷台灣卡（例如 Richart）已經在日本那邊記過的，會自動對上不重複新增，並補上實際扣的台幣。</div>` : ''}
    ${sec('missing', '漏記：明細有、紀錄沒有')}${sec('near', '金額不同')}${sec('match', '已記錄')}
    ${res.extras.length ? `<div class="set-h">紀錄有、明細沒有（${res.extras.length}）</div><div class="hint" style="margin:-4px 6px 8px">可能還沒請款、記錯帳戶、現金付款，或是重複記了。點開可以修改。</div><div class="tx-group">${res.extras.map(t => txRow(t) + (t._dupOf ? `<div class="rec-dup"><span>${icon('alert')}和另一筆同金額、同一天，可能重複</span><button class="mini-btn" data-rdel="${esc(t.id)}">刪除這筆</button></div>` : '')).join('')}</div>` : ''}
    <div class="rec-foot"><button class="btn sec rc-later" id="rc-later" type="button">${icon('clock')}稍後確認</button><button class="btn" id="rc-go" ${R.mode === 'view' || !(nAdd + nFix) ? 'disabled' : ''}>${icon('check')}${R.mode === 'view' ? '只檢視，不寫入' : !(nAdd + nFix) ? '全部都已記錄，不需處理' : `執行：新增 ${nAdd} 筆${nFix ? `・更新 ${nFix} 筆` : ''}`}</button></div>`);
  const root = $('#acc-body');
  bindTx(root);
  $('#rc-acc').onchange = e => { R.acc = e.target.value; rows.forEach(r => r._touched = false); renderReconcile(); };
  $$('[name=rc-mode]', root).forEach(x => x.onchange = () => { R.mode = x.value; rows.forEach(r => r._touched = false); renderReconcile(); });
  $$('[data-ra]', root).forEach(x => x.onchange = () => { const r = rows[Number(x.dataset.ra)]; r.act = x.value; r._touched = true; const sc = root.scrollTop; renderReconcile(); $('#acc-body').scrollTop = sc; });
  $$('[data-rc]', root).forEach(x => x.onchange = () => { rows[Number(x.dataset.rc)].category = x.value; });
  $('#rc-go').onclick = runReconcile;
  $$('[data-rdel]', root).forEach(b => b.onclick = async () => {
    const t = S.txs.find(x => x.id === b.dataset.rdel); if (!t) return;
    if (!await askConfirm(`刪除這筆重複的紀錄？\n${t.date} ${t.store || t.note || t.category} ${money(t.original, t.currency)}`)) return;
    await localDeleteTx(t.id); renderPage(); renderSync(); sync();
    const sc = root.scrollTop; renderReconcile(); $('#acc-body').scrollTop = sc; toast('已刪除');
  });
  if ($('#rc-ai')) $('#rc-ai').onclick = () => runRecAI(res);
  bindRecAI(root);
  $('#rc-later').onclick = async () => {
    if (!R.draftId) R.draftId = await saveDraft(Object.assign({}, R.info, { docType: 'list', listType: /bank/.test(R.info.listType) ? 'bank' : 'card', transactions: R.rows.map(x => { const y = Object.assign({}, x); delete y.act; delete y.status; delete y.tx; delete y.cands; return y; }) }), R.info.fromLabel || '');
    draftLater('acc');
  };
}
// ---------- AI 對帳：程式對不上的，交給 AI 判斷原因、建議處理 ----------
const AI_ACT = { match: ['配對', 'okCircle'], add: ['補記', 'plusCircle'], fix: ['改金額', 'pencil'], delete: ['刪除重複', 'trash'], ignore: ['不用處理', 'info'] };
async function runRecAI(res) {
  const R = S.rec, CUR = R.info.currency === 'TWD' ? 'TWD' : 'JPY';
  if (!canOnline()) return toast('要連線才能用 AI 對帳');
  const rows = R.rows.map((r, i) => [r, i]).filter(([r]) => r.status !== 'match').map(([r, i]) => ({ i, date: r.date, desc: r.desc, amount: r.amount, direction: r.direction === 'in' ? '入帳' : '扣款', foreign: r.foreignAmount ? r.foreignAmount + ' ' + (r.foreignCurrency || 'JPY') : undefined, nearRecord: r.status === 'near' && r.match ? r.match.id : undefined }));
  const pool = new Map();
  res.extras.forEach(t => pool.set(t.id, t));
  R.rows.forEach(r => { if (r.status === 'near' && r.match) pool.set(r.match.id, r.match); });
  const txs = [...pool.values()].map(t => {
    const v = recVal(t, { amount: 0, foreignAmount: 0 }, CUR);
    return { id: t.id, date: t.date, type: t.type, category: t.category, sub: t.sub || undefined, store: t.store || undefined, note: t.note || undefined,
      amount: t.type === '振替' && t.toAccount === R.acc ? (t.toAmount || t.original) : (v.v != null ? v.v : t.original), currency: t.currency,
      direction: (t.type === '收入' || (t.type === '振替' && t.toAccount === R.acc)) ? '入帳' : '扣款', from: t.type === '振替' ? t.account : undefined, to: t.type === '振替' ? t.toAccount : undefined, source: t.source || undefined };
  });
  const pill = aiPill('AI 對帳中');
  try {
    const out = await api('reconcileAI', { account: R.acc, currency: CUR, rows, txs }, 150000);
    pill.done();
    R.ai = { items: (out.items || []).map(x => Object.assign(x, { on: x.action !== 'ignore' })), summary: out.summary || '' };
    if (!R.ai.items.length) toast('AI 沒有找到可以處理的項目');
    const sc = $('#acc-body').scrollTop; renderReconcile(); $('#acc-body').scrollTop = sc;
    const card = $('#rc-aiBox'); if (card) card.scrollIntoView({ block: 'start', behavior: 'smooth' });
  } catch (e) { pill.done(); toast(/未知的動作/.test(e.message) ? 'AI 對帳需要先更新 Code.gs' : 'AI 對帳失敗：' + e.message, 5000); }
}
function aiRecHtml(R) {
  const CUR = R.info.currency === 'TWD' ? 'TWD' : 'JPY';
  const tx = id => S.txs.find(t => t.id === id);
  const line = it => {
    const r = it.row != null ? R.rows[it.row] : null;
    const ts = it.txIds.map(tx).filter(Boolean);
    const left = r ? `明細 ${fmtMD(r.date)} ${esc(r.desc || '')} ${money(r.amount, CUR)}` : '';
    const right = ts.map(t => `${fmtMD(t.date)} ${esc(t.note || t.store || t.sub || t.category)} ${money(t.type === '振替' && t.toAccount === R.acc ? (t.toAmount || t.original) : t.original, t.currency)}`).join(' ＋ ');
    return `${left}${left && right ? ' ↔ ' : ''}${right ? '紀錄 ' + right : ''}${it.action === 'fix' && it.amount ? `・改成 ${money(it.amount, CUR)}` : ''}${it.action === 'add' && it.category ? `・分類 ${esc(it.category)}` : ''}`;
  };
  const items = R.ai.items;
  return `<div class="rec-aibox" id="rc-aiBox">
    ${R.ai.summary ? `<div class="rec-aisum">${icon('sparkles')}<span>${esc(R.ai.summary)}</span></div>` : ''}
    ${items.map((it, k) => `<label class="rec-aiit ${it.action}"><input type="checkbox" data-aion="${k}" ${it.on ? 'checked' : ''} ${it.action === 'ignore' ? 'disabled' : ''}>
      <div class="mid"><b>${icon(AI_ACT[it.action][1])}${AI_ACT[it.action][0]}</b><small>${line(it)}</small><small class="why">${esc(it.reason)}</small></div></label>`).join('')}
    ${items.some(x => x.action !== 'ignore') ? `<button class="btn" id="rc-aiGo">${icon('check')}套用勾選的建議</button>` : ''}
  </div>`;
}
function bindRecAI(root) {
  const R = S.rec; if (!R || !R.ai) return;
  $$('[data-aion]', root).forEach(x => x.onchange = () => { R.ai.items[Number(x.dataset.aion)].on = x.checked; });
  if ($('#rc-aiGo')) $('#rc-aiGo').onclick = async () => {
    const sel = R.ai.items.filter(x => x.on && x.action !== 'ignore');
    if (!sel.length) return toast('沒有勾選任何建議');
    const dels = sel.filter(x => x.action === 'delete').flatMap(x => x.txIds);
    if (dels.length && !await askConfirm(`會刪除 ${dels.length} 筆重複的紀錄，其他建議只會改這次的對帳設定（最後按「執行」才寫入）。確定套用？`, { ok: '套用' })) return;
    for (const it of sel) {
      const r = it.row != null ? R.rows[it.row] : null;
      if (it.action === 'match' && r && it.txIds.length) { r._force = { ids: it.txIds }; r.act = 'skip'; r._touched = true; }
      else if (it.action === 'add' && r) { r._force = null; r.act = 'add'; r._touched = true; if (it.category) r.category = it.category; }
      else if (it.action === 'fix' && r && it.txIds.length) { r._force = { ids: it.txIds.slice(0, 1), near: true }; r.act = 'fix'; r._touched = true; }
      else if (it.action === 'delete') for (const id of it.txIds) if (S.txs.some(t => t.id === id)) await localDeleteTx(id);
    }
    R.ai = null;
    renderPage(); renderSync(); if (dels.length) sync();
    renderReconcile(); toast(`已套用 ${sel.length} 項建議${dels.length ? `（刪除 ${dels.length} 筆重複）` : ''}，確認後按「執行」寫入`, 4000);
  };
}
async function runReconcile() {
  const R = S.rec, rows = R.rows, acc = R.acc, CUR = R.info.currency === 'TWD' ? 'TWD' : 'JPY';
  const todo = rows.filter(r => r.act === 'add' || (r.act === 'fix' && r.match));
  // 台幣明細：已對上的日本消費，順便補上實際扣的台幣
  if (CUR === 'TWD') for (const r of rows) {
    const t = r.match;
    if (r.status === 'match' && t && t.currency === 'JPY' && Math.round(Number(t.twd) || 0) !== Math.round(r.amount)) await localSaveTx(Object.assign({}, t, { twd: Math.round(r.amount) }), true);
  }
  if (!todo.length) return;
  if (!await askConfirm(`對「${acc}」新增 ${rows.filter(r => r.act === 'add').length} 筆、更新 ${rows.filter(r => r.act === 'fix').length} 筆？`)) return;
  busy(true, '寫入中…', `0 / ${todo.length}`);
  const seen = {}; let n = 0, skipped = 0;
  for (const r of rows) {
    const k = r.date + '|' + r.amount + '|' + r.desc; seen[k] = (seen[k] || 0) + 1;
    if (r.act === 'add') {
      const id = 'ST' + hashStr(acc + '|' + k + '|' + seen[k]);
      if (S.txs.some(x => x.id === id)) { skipped++; continue; }
      const isIn = r.direction === 'in';
      let money0 = { currency: 'JPY', original: r.amount, jpy: r.amount, rate: 1 };
      if (CUR === 'TWD') {
        if (r.foreignAmount > 0 && (r.foreignCurrency || 'JPY') === 'JPY') money0 = { currency: 'JPY', original: r.foreignAmount, jpy: r.foreignAmount, rate: 1, twd: Math.round(r.amount) };
        else { const rt = (S.rates[r.date] && S.rates[r.date].rate) || latestRate(); money0 = { currency: 'TWD', original: r.amount, jpy: Math.round(r.amount * rt), rate: rt }; }
      }
      await localSaveTx(Object.assign({ id, date: r.date, type: isIn ? '收入' : '支出' }, money0, { createdAt: Date.now() + n,
        category: r.category || (isIn ? '退款' : '其他'), account: acc, toAccount: '', store: r.desc, note: '刷卡明細補登', source: '刷卡明細', items: [], sub: '', trip: '', excl: '' }), false);
      n++;
    } else if (r.act === 'fix' && r.match) {
      const t = r.match;
      const upd = CUR === 'TWD'
        ? (t.currency === 'JPY' ? { twd: Math.round(r.amount) } : { original: r.amount, jpy: Math.round(r.amount * (t.rate || latestRate())) })
        : t.currency === 'JPY' ? { original: r.amount, jpy: r.amount } : { jpy: r.amount, rate: Math.round(r.amount / t.original * 10000) / 10000, rateEstimated: false };
      await localSaveTx(Object.assign({}, t, upd, { note: CUR === 'TWD' && t.currency === 'JPY' ? t.note : [t.note, '依刷卡明細修正金額'].filter(Boolean).join('｜') }), true);
      n++;
    }
    $('#busySub').textContent = `${n} / ${todo.length}`;
  }
  busy(false);
  toast(`✓ 完成：寫入 ${n} 筆${skipped ? `（${skipped} 筆先前已補過）` : ''}`, 3500);
  if (R.draftId) { await dropDraft(R.draftId); R.draftId = null; }
  renderPage(); renderSync(); sync();
  renderReconcile();
}

// ---------- NFC 感應 IC 卡（App 版）----------
/** Suica 履歷的「利用種別」→ 類型 */
function icKind(rec) {
  const p = rec.process, t = rec.terminal;
  if ([0x02, 0x14, 0x15, 0x49].includes(p)) return 'charge';
  if ([0x46, 0x4A, 0x4B, 0x48].includes(p) || [0xC7, 0xC8].includes(t)) return 'purchase';
  if ([0x0D, 0x0F, 0x1F, 0x23].includes(p) || t === 0x05) return 'bus';
  if ([0x01, 0x03, 0x04, 0x05, 0x06, 0x07, 0x16].includes(p)) return 'transit';
  return 'other';
}
/** 讀到的原始履歷（新→舊）→ 匯入格式；金額 = 前一筆餘額 − 本筆餘額 */
function icRecordsToRows(recs) {
  const rows = [];
  for (let i = 0; i < recs.length - 1; i++) {
    const r = recs[i], older = recs[i + 1];
    const diff = older.balance - r.balance;
    if (!diff) continue;
    const k = icKind(r);
    const dir = diff < 0 ? 'in' : 'out';
    const st = (l, s2) => l || s2 ? `${l}-${s2}` : '';
    const desc = k === 'charge' ? 'チャージ' : k === 'purchase' ? '物販' : k === 'bus' ? 'バス' : k === 'transit' ? '電車' : (dir === 'in' ? '入金' : '其他');
    rows.push({
      date: r.date, desc, amount: Math.abs(diff), direction: dir,
      kind: k === 'bus' ? 'transit' : k === 'other' ? (dir === 'in' ? 'refund' : 'other') : k,
      from: k === 'transit' ? st(r.inLine, r.inStation) : '', to: k === 'transit' ? st(r.outLine, r.outStation) : '',
      balance: r.balance, category: k === 'transit' || k === 'bus' ? '交通' : k === 'purchase' ? '餐飲' : dir === 'in' && k !== 'charge' ? '退款' : k === 'charge' ? '' : '其他',
    });
  }
  return rows;
}
async function readICCard(target) {
  try {
    const d = await nativeCall('readSuica');
    const recs = d.records || [];
    if (recs.length < 2) return toast('卡片裡沒有足夠的履歷', 3500);
    const rows = icRecordsToRows(recs);
    const remembered = (S.prefs.icMap || {})[d.idm];
    S.batchTarget = target || (remembered && accMap()[remembered] ? remembered : null);
    openBatch({ docType: 'list', listType: 'ic_card', accountName: remembered || '', suggestedAccount: S.batchTarget || '', transactions: rows, idm: d.idm, fromNFC: true });
    toast(`讀到 ${rows.length} 筆（卡片最多保留最近 20 筆）`, 3000);
  } catch (e) {
    if (/cancel|取消|invalidated by user|Session invalidated/i.test(e.message)) return;
    toast('讀取失敗：' + e.message, 4500);
  }
}

// ---------- 多筆明細匯入（IC 卡履歷、信用卡明細…）----------
const KIND_LBL = { transit: '乘車', purchase: '購物', charge: '儲值', refund: '退款', income: '收入', other: '' };
function hashStr(str) { let h = 5381; for (const c of str) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return h.toString(36); }
function openBatch(r, draftId) {
  S.batch = { r, draftId, edit: null };
  const target = S.batchTarget && accMap()[S.batchTarget] ? S.batchTarget : r.suggestedAccount && accMap()[r.suggestedAccount] ? r.suggestedAccount : (visibleAccounts().find(a => a.type === '電子錢包') || visibleAccounts()[0] || {}).name;
  S.batchTarget = null;
  S.batch.target = target;
  renderBatch();
}
function renderBatch() {
  const { r } = S.batch, target = S.batch.target;
  const accs = visibleAccounts();
  const hasCharge = r.transactions.some(t => t.kind === 'charge');
  const memSrc = r.idm && (S.prefs.icSrc || {})[r.idm];
  const src = S.batch.src || (memSrc && accMap()[memSrc] ? memSrc : null) || (accs.find(a => a.type === '信用卡') || accs.find(a => a.type === '現金') || accs[0] || {}).name;
  S.batch.src = src;
  // 重複判斷：同帳戶、同日期、同金額、同方向
  const seen = {};
  r.transactions.forEach(t => {
    const type = t.kind === 'charge' ? '振替' : t.direction === 'in' ? '收入' : '支出';
    t._dup = S.txs.some(x => x.date === t.date && Math.abs((x.original || x.jpy) - t.amount) < 0.01 && x.type === type && (type === '振替' ? x.toAccount === target : x.account === target));
    const k = t.date + '|' + t.amount + '|' + t.desc + '|' + (t.balance == null ? '' : t.balance);
    seen[k] = (seen[k] || 0) + 1; t._key = k + '|' + seen[k];
  });
  const opts = (sel, list) => list.map(c => `<option ${c.name === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const accOpt = sel => accs.map(a => `<option value="${esc(a.name)}" ${a.name === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
  const title = r.listType === 'ic_card' ? 'IC 卡履歷' : r.listType === 'card' ? '信用卡明細' : '明細匯入';
  openSheet('detail', title, `<div class="hint" style="margin:6px 4px 12px">${r.fromCSV ? `從 ${r.fromLabel || 'CSV'} 直接讀到（沒用 AI）` : 'AI 讀到'} ${r.transactions.length} 筆${r.accountName ? `（${esc(r.accountName)}）` : ''}。確認帳戶與分類，勾選要匯入的紀錄。</div>
    <div class="form-group">
      <div class="frow"><label>帳戶</label><select id="bt-acc">${accOpt(target)}</select></div>
      ${hasCharge ? `<div class="frow"><label>儲值來源</label><select id="bt-src">${accOpt(src)}</select></div>` : ''}
    </div>
    ${hasCharge ? '<div class="hint">儲值會記成「轉帳」：從儲值來源轉到這個帳戶，不算支出。</div>' : ''}
    <div class="form-group">${r.transactions.map((t, i) => {
      if (t._chk == null) t._chk = !t._dup;
      const ty = t.kind === 'charge' ? '振替' : t.direction === 'in' ? '收入' : '支出';
      const row = `<div class="chk batch-row ${t._dup ? 'dup' : ''} ${S.batch.edit === i ? 'editing' : ''}"><input type="checkbox" data-bi="${i}" ${t._chk ? 'checked' : ''} aria-label="選取">
      <button class="mid bt-open" data-be="${i}"><b>${esc(t.desc || t.category || KIND_LBL[t.kind])}${t.from && r.fromNFC ? ` <span class="faint" style="font-weight:500;font-size:12px">${esc(t.from)}→${esc(t.to)}</span>` : ''}</b><small>${fmtMD(t.date)}・${ty === '振替' ? (t.srcHint === 'cash' ? '現金儲值' : '儲值／振替') : esc(t.category || '未分類')}${t.balance != null ? '・餘額 ' + yen(t.balance) : ''}${t._dup ? '・<span class="exp">可能已記過</span>' : ''}${t._edited ? '・<span style="color:var(--brand-ink)">已修改</span>' : ''}</small></button>
      <b class="num ${t.direction === 'in' ? 'inc' : ''}">${t.direction === 'in' ? '+' : '-'}${yen(t.amount)}</b>
      <button class="bt-pen" data-be="${i}" aria-label="編輯這筆">${icon('pencil')}</button></div>`;
      if (S.batch.edit !== i) return row;
      return row + `<div class="bt-edit" data-bed="${i}">
        <div class="seg" id="bte-type">${['支出', '收入', '振替'].map(x => `<button type="button" class="${x === ty ? 'on' : ''}" data-bty="${x}">${TL(x)}</button>`).join('')}</div>
        <div class="form-group" style="margin:10px 0">
          <div class="frow"><label>日期</label><input type="date" id="bte-date" value="${esc(t.date)}"></div>
          <div class="frow"><label>店家</label><input id="bte-desc" value="${esc(t.desc || '')}" placeholder="店家或說明"></div>
          <div class="frow"><label>金額</label><input id="bte-amt" inputmode="decimal" value="${esc(t.amount)}"></div>
          <div class="frow" id="bte-catRow" ${ty === '振替' ? 'style="display:none"' : ''}><label>分類</label><select id="bte-cat">${opts(t.category, cats(ty === '收入' ? '收入' : '支出'))}</select></div>
        </div>
        <div class="btn-row" style="margin:0"><button class="btn sec" id="bte-cancel" type="button">取消</button><button class="btn" id="bte-ok" type="button">${icon('check')}完成這筆</button></div>
      </div>`;
    }).join('')}</div>
    <button class="btn" id="bt-go">${icon('check')}匯入勾選的紀錄</button>
    <button class="btn sec" id="bt-later" style="margin-top:8px">${icon('clock')}稍後確認</button>
    <div class="hint" style="margin-top:10px">同一張截圖重複匯入不會產生重複資料。「可能已記過」是指這個帳戶在同一天已有相同金額的紀錄，預設不勾選。</div>`);
  $('#bt-acc').onchange = e => { S.batch.target = e.target.value; renderBatch(); };
  if ($('#bt-src')) $('#bt-src').onchange = e => { S.batch.src = e.target.value; };
  const upd = () => {
    const ck = $$('#d-body [data-bi]:checked'); const n = ck.length;
    const sum = ck.reduce((a, c) => a + Number(r.transactions[Number(c.dataset.bi)].amount || 0), 0);
    $('#bt-go').innerHTML = icon('check') + `匯入 ${n} 筆${n ? `（${yen(sum)}）` : ''}`; $('#bt-go').disabled = !n;
  };
  $$('#d-body [data-bi]').forEach(c => c.onchange = () => { r.transactions[Number(c.dataset.bi)]._chk = c.checked; upd(); }); upd();
  // 點一筆就地展開編輯
  const keepScroll = fn => { const b = $('#d-body'), y = b.scrollTop; fn(); $('#d-body').scrollTop = y; };
  $$('#d-body [data-be]').forEach(b => b.onclick = e => { e.preventDefault(); const i = Number(b.dataset.be); keepScroll(() => { S.batch.edit = S.batch.edit === i ? null : i; renderBatch(); }); });
  if (S.batch.edit != null && $('#bte-ok')) {
    const t = r.transactions[S.batch.edit];
    let ty = t.kind === 'charge' ? '振替' : t.direction === 'in' ? '收入' : '支出';
    $$('#bte-type [data-bty]').forEach(b => b.onclick = () => {
      ty = b.dataset.bty; $$('#bte-type [data-bty]').forEach(x => x.classList.toggle('on', x === b));
      $('#bte-catRow').style.display = ty === '振替' ? 'none' : '';
      if (ty !== '振替') $('#bte-cat').innerHTML = opts($('#bte-cat').value, cats(ty));
    });
    $('#bte-cancel').onclick = () => keepScroll(() => { S.batch.edit = null; renderBatch(); });
    $('#bte-ok').onclick = () => {
      const amt = parseAmt($('#bte-amt').value);
      if (!(amt > 0)) return toast('金額格式錯誤');
      if (!$('#bte-date').value) return toast('請選日期');
      Object.assign(t, { date: $('#bte-date').value, desc: $('#bte-desc').value.trim(), amount: amt, _edited: true, _chk: true });
      if (ty === '振替') Object.assign(t, { kind: 'charge', direction: 'in' });
      else { t.direction = ty === '收入' ? 'in' : 'out'; if (t.kind === 'charge') t.kind = ty === '收入' ? 'income' : 'purchase'; t.category = $('#bte-cat').value; }
      keepScroll(() => { S.batch.edit = null; renderBatch(); });
    };
  }
  $('#bt-go').onclick = runBatch;
  $('#bt-later').onclick = async () => { if (!S.batch.draftId) S.batch.draftId = await saveDraft(S.batch.r, S.batch.r.fromLabel || ''); draftLater(); };
}
async function runBatch() {
  const { r, draftId } = S.batch, target = S.batch.target, src = $('#bt-src') ? $('#bt-src').value : S.batch.src;
  const picked = $$('#d-body [data-bi]:checked').map(c => Number(c.dataset.bi));
  if (picked.some(i => r.transactions[i].kind === 'charge') && src === target) return toast('儲值來源不能跟帳戶相同');
  busy(true, '匯入中…', `0 / ${picked.length}`);
  let n = 0;
  for (const i of picked) {
    const t = r.transactions[i];
    const cat = t.kind === 'charge' ? '儲值' : t.category || (t.direction === 'in' ? '其他收入' : '其他');
    const base = { id: 'AI' + hashStr(target + '|' + t._key), date: t.date, currency: 'JPY', original: t.amount, jpy: t.amount, rate: 1, createdAt: Date.now() + n,
      source: r.fromCSV ? (r.fromLabel || 'CSV') + '匯入' : 'AI明細', items: [], note: t.kind === 'transit' ? (t.desc.includes('→') ? t.desc : [t.desc, t.from && t.to ? `駅コード ${t.from}→${t.to}` : ''].filter(Boolean).join(' ')) : '', store: t.kind === 'transit' || t.kind === 'charge' ? '' : t.desc, sub: '', trip: '', excl: '' };
    let tx;
    const cashAcc = defaultPayAccount();
    if (t.kind === 'charge') tx = Object.assign(base, { type: '振替', category: cat, account: t.srcHint === 'cash' && cashAcc && cashAcc !== target ? cashAcc : src, toAccount: target, store: '', note: t.desc });
    else if (t.direction === 'in') tx = Object.assign(base, { type: '收入', category: cat, account: target });
    else tx = Object.assign(base, { type: '支出', category: cat, account: target, sub: t.kind === 'transit' ? (/バス|bus|巴士|公車/i.test(t.desc) ? '巴士' : '電車') : '' });
    if (!S.txs.some(x => x.id === tx.id)) { await localSaveTx(tx, false); n++; }
    $('#busySub').textContent = `${n} / ${picked.length}`;
  }
  if (r.idm) { S.prefs.icMap = Object.assign({}, S.prefs.icMap, { [r.idm]: target }); if (picked.some(i => r.transactions[i].kind === 'charge')) S.prefs.icSrc = Object.assign({}, S.prefs.icSrc, { [r.idm]: src }); await persist('prefs'); }
  if (draftId) { await DB.del('drafts', draftId); await reload(); }
  busy(false); closeSheet('detail');
  toast(`✓ 已匯入 ${n} 筆${picked.length - n ? `（${picked.length - n} 筆已存在）` : ''}`, 3500);
  renderPage(); renderSync(); sync();
  setTimeout(() => openAccount(target, 'all'), 400);
  if ($('#sh-acc').classList.contains('on')) openAccount(target, 'all');
}
