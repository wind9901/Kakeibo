// IKURAですか — 設定與外觀
// （由 app.js 拆分；檔案依 index.html 的順序載入，彼此共用全域函式）
'use strict';
// ---------- 設定 ----------
// ---------- 設定（Apple 風格：左側選單、右側內容）----------
const SET_TITLES = { manage: '帳本管理中心', conn: '連線與同步', ai: 'AI 辨識', acc: '帳戶', cat: '記帳分類', period: '記帳區間', budget: '每月支出上限', look: '外觀', import: '對帳・匯入明細', offline: '離線', about: '其他', log: '版本更新紀錄', brokers: '股票帳戶' };
const setWide = () => matchMedia('(min-width: 700px)').matches;
function showPane(p, title, back) {
  if (p === 'manage') management.open();
  S.setPane = p; if (p === 'dyn') S.dynBack = back || 'acc';
  $('#set-wrap').classList.toggle('detail', !!p);
  $$('.set-pane').forEach(x => x.classList.toggle('on', x.dataset.pane === p));
  const navKey = p === 'dyn' ? S.dynBack : p;
  $$('.set-item').forEach(b => b.classList.toggle('on', b.dataset.pane === navKey));
  $('#set-title').textContent = title || SET_TITLES[p] || '';
  $('#set-back').textContent = p === 'dyn' ? '‹ ' + (SET_TITLES[S.dynBack] || '設定') : '‹ 設定';
  $('#set-panes').scrollTop = 0;
}
function showDyn(title, html, back) {
  $('#set-dyn').innerHTML = html; hydrate($('#set-dyn'));
  showPane('dyn', title, back);
}
// ---------- 外觀：主題、深淺色、液態玻璃（存在這台裝置）----------
const THEMES = [['', 'IKURA', '#1F3D33', '#C2271D'], ['teal', '深青', '#0f4c5c', '#e07a2f'], ['forest', '森林', '#2f5d3a', '#d9822b'], ['indigo', '夜藍', '#26346f', '#e0533d'], ['rose', '玫瑰', '#6b2a3f', '#d6456b'], ['amber', '琥珀', '#5a3a12', '#d98a1c'], ['graphite', '石墨', '#2b2f33', '#e04a2f']];
function getLook() { try { return Object.assign({ theme: '', mode: 'auto', glass: false, glassA: 45 }, JSON.parse(localStorage.getItem('kakeibo-look') || '{}')); } catch (e) { return { theme: '', mode: 'auto', glass: false, glassA: 45 }; } }
function applyLook(l) {
  l = l || getLook();
  const r = document.documentElement;
  if (l.theme) r.dataset.theme = l.theme; else delete r.dataset.theme;
  if (l.mode && l.mode !== 'auto') r.dataset.mode = l.mode; else delete r.dataset.mode;
  r.classList.toggle('glass', !!l.glass);
  const t = Math.max(0, Math.min(100, Number(l.glassA) || 0));
  r.style.setProperty('--glass-a', (100 - t * 0.85).toFixed(0) + '%');   // 表面不透明度：100%（實）→ 15%（很透明）
  r.style.setProperty('--glass-blur', (12 + t * 0.18).toFixed(0) + 'px');
  // 狀態列顏色跟著深淺色
  const dark = l.mode === 'dark' || (l.mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  $$('meta[name=theme-color]').forEach(m => { m.removeAttribute('media'); m.content = dark ? (getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#121614') : '#ffffff'; });
  if (typeof S !== 'undefined' && $('#tabbar') && $('#tabbar').children.length) renderDock();
}
function saveLook(patch) { const l = Object.assign(getLook(), patch); try { localStorage.setItem('kakeibo-look', JSON.stringify(l)); } catch (e) {} applyLook(l); renderLook(); if (S.page === 'car' || S.page === 'ana' || S.page === 'home') renderPage(); }
function renderLook() {
  const l = getLook();
  if (!$('#lk-theme')) return;
  $('#lk-theme').innerHTML = THEMES.map(([k, n, a, b]) => `<button type="button" data-th="${k}" class="${(l.theme || '') === k ? 'on' : ''}"><span class="sw" style="background:linear-gradient(135deg,${a} 55%,${b} 55%)"></span>${n}</button>`).join('');
  $$('#lk-theme [data-th]').forEach(b => b.onclick = () => saveLook({ theme: b.dataset.th }));
  $$('#lk-mode [data-md]').forEach(b => { b.classList.toggle('on', b.dataset.md === (l.mode || 'auto')); b.onclick = () => saveLook({ mode: b.dataset.md }); });
  $('#lk-glass').checked = !!l.glass;
  $('#lk-glass').onchange = () => saveLook({ glass: $('#lk-glass').checked });
  $('#lk-glassRow').classList.toggle('hidden', !l.glass);
  $('#lk-glassA').value = l.glassA; $('#lk-glassV').textContent = l.glassA + '%';
  $('#lk-glassA').oninput = () => { const v = Number($('#lk-glassA').value); $('#lk-glassV').textContent = v + '%'; const x = Object.assign(getLook(), { glassA: v }); applyLook(x); };
  $('#lk-glassA').onchange = () => saveLook({ glassA: Number($('#lk-glassA').value) });
  const ord = pageOrder(l);
  $('#lk-order').innerHTML = ord.map((k, i) => `<div class="ord-row"><span class="n">${i + 1}</span><span class="grow">${icon(PAGES[k][1])}${PAGES[k][0]}</span><button type="button" data-om="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="往前">${icon('arrowUp')}</button><button type="button" data-om="${i}" data-d="1" ${i === ord.length - 1 ? 'disabled' : ''} aria-label="往後">${icon('arrowDown')}</button></div>`).join('')
    + `<div class="ord-row"><span class="grow" style="font-weight:500;color:var(--muted);font-size:13.5px">左右滑動：${ord.map(k => PAGES[k][0]).join(' ⇄ ')}</span><button type="button" id="lk-ordReset" style="width:auto;padding:0 10px;font-size:13px">預設</button></div>`;
  $$('#lk-order [data-om]').forEach(b => b.onclick = () => { const o = ord.slice(), i = Number(b.dataset.om), j = i + Number(b.dataset.d); [o[i], o[j]] = [o[j], o[i]]; saveLook({ order: o }); });
  $('#lk-ordReset').onclick = () => saveLook({ order: DEF_ORDER.slice() });
  const th = THEMES.find(t => t[0] === (l.theme || ''));
  if ($('#nv-look')) $('#nv-look').textContent = (th ? th[1] : '') + (l.glass ? '・玻璃' : '');
}
applyLook();
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyLook()); } catch (e) {}

function fillSetNav() {
  renderLook(); renderLog(); renderBrokers();
  if ($('#pw-clear')) { const n = pdfPwList().length; $('#pw-clear').textContent = n ? `清除 ${n} 組` : '沒有記住'; $('#pw-clear').disabled = !n; $('#pw-clear').onclick = async () => { if (await askConfirm('清除這台裝置記住的 PDF 密碼？')) { pdfPwSave([]); if (pdfPwList().length) return toast('清除失敗，請檢查瀏覽器儲存權限'); fillSetNav(); toast('已清除'); } }; }
  const st = S.meta.settings;
  const nv = {
    conn: !S.conn.url ? '未連線' : navigator.onLine ? (pendingCount() ? pendingCount() + ' 筆待同步' : '已同步') : '離線',
    ai: st ? (st.provider === 'claude' ? 'Claude' : 'Gemini') + (st.hasKey ? '' : '・未設定') : '',
    acc: S.meta.accounts.length + ' 個', cat: (cats('支出').length + cats('收入').length + cats('振替').length) + ' 個',
    budget: Object.keys(budgets()).length ? Object.keys(budgets()).length + ' 個分類' : '',
    period: monthStartDay() === 1 ? '每月 1 日' : `每月 ${monthStartDay()} 日${monthShift() ? '・遇假日提前' : ''}`, import: '', log: 'v' + APP_VER, brokers: brokerList().length ? brokerList().length + ' 個' : '', offline: S.prefs.queuePhotos ? '開啟' : '關閉', about: '',
  };
  Object.keys(nv).forEach(k => { const el = $('#nv-' + k); if (el) el.textContent = nv[k]; });
}
/** 可以加很多組的標籤輸入（卡號末 4 碼、關鍵字） */
function tagBox(box, vals, defs, check, ph) {
  box._vals = vals.slice();
  const draw = () => {
    box.innerHTML = box._vals.map((v, i) => `<span class="tg">${esc(v)}<button type="button" data-rm="${i}" aria-label="移除">${icon('x')}</button></span>`).join('')
      + defs.map(v => `<span class="tg def">${esc(v)}</span>`).join('')
      + `<input placeholder="${esc(ph)}" ${box.dataset.kind === 'l4' ? 'inputmode="numeric" maxlength="4"' : ''} enterkeyhint="done">`;
    const inp = $('input', box);
    const add = () => { const v0 = inp.value.trim(); if (!v0) return; const v = check(v0); if (v && !box._vals.includes(v)) { box._vals.push(v); draw(); $('input', box).focus(); } else if (v) inp.value = ''; };
    inp.onkeydown = e => { if (e.key === 'Enter' || e.key === ',' || e.key === '、') { e.preventDefault(); add(); } };
    inp.onblur = add;
    $$('[data-rm]', box).forEach(b => b.onclick = () => { box._vals.splice(Number(b.dataset.rm), 1); draw(); });
  };
  draw();
}
const tagVals = box => { const inp = $('input', box); if (inp && inp.value.trim()) inp.onblur(); return box._vals || []; };
function renderAccMgr() {
  const b = balances();
  const types = accountTypes();
  S.mgrTab = S.mgrTab && (S.mgrTab === '全部' || types.includes(S.mgrTab)) ? S.mgrTab : '全部';
  $('#accMgrTabs').innerHTML = ['全部'].concat(types).map(t => `<button class="chip ${t === S.mgrTab ? 'on' : ''}" data-mt="${esc(t)}">${t === '全部' ? '全部' : typeIcon(t, 'ii') + ' ' + esc(t)}<span class="faint" style="margin-left:4px">${t === '全部' ? b.list.length : b.list.filter(a => a.type === t).length}</span></button>`).join('');
  $$('#accMgrTabs [data-mt]').forEach(x => x.onclick = () => { S.mgrTab = x.dataset.mt; renderAccMgr(); });
  const lst = b.list.filter(a => S.mgrTab === '全部' || a.type === S.mgrTab);
  $('#acc-list').innerHTML = lst.length ? lst.map(a => `<button class="acc-row" data-acced="${esc(a.name)}"><span class="acc-ic">${typeIcon(a.type)}</span>
      <span class="nm"><b>${esc(a.name)}</b><small>${esc(a.type)}${a.currency === 'TWD' ? '・台幣' : ''}</small></span>
      <span class="num ${a.balance < 0 ? 'exp' : ''}" style="font-weight:650">${money(a.balance, a.currency)}</span><span class="chev">›</span></button>`).join('')
    : `<div class="empty" style="padding:16px">這個標籤還沒有帳戶</div>`;
  $$('#acc-list [data-acced]').forEach(x => x.onclick = () => editAccountPane(x.dataset.acced));
  const dp = $('#acc-defPay');
  if (dp) {
    const cur = defaultPayAccount('JPY');
    dp.innerHTML = visibleAccounts().map(a => `<option ${a.name === cur ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
    dp.onchange = async () => {
      S.prefs.defaultPay = dp.value; await persist('prefs');
      await DB.put('ops', { op: 'settings', settings: { defaultPay: dp.value } }); await reload(); renderSync(); sync(); toast('✓ 已設定');
    };
  }
}
function openSettings(arg) {
  renderSetFinder();
  $('#c-url').value = S.conn.url; $('#c-token').value = S.conn.token;
  $('#c-state').textContent = S.conn.url ? (S.lastSync ? '上次同步：' + new Date(S.lastSync).toLocaleString('zh-TW') : '尚未同步') + (S.syncErr ? '・錯誤：' + S.syncErr : '') : '在試算表選單「記帳 App → 顯示連線碼」取得連線碼。';
  const st = S.meta.settings;
  if (st) { $('#ai-prov').value = st.provider; $('#ai-model').value = st.model || ''; $('#ai-email').checked = !!st.emailReports; }
  $('#ai-state').innerHTML = st ? `AI Key：${st.hasKey ? '已設定' : '未設定'}・地圖 Key：${st.hasPlacesKey ? '已設定 <button class="link" id="ai-placesClr">清除</button>' : '未設定（改用 AI 搜尋）'}` : '連線後可設定';
  $('#ai-pres').textContent = '';
  $('#ai-ptest').onclick = async () => {
    if (!canOnline()) return toast('要連線才能測試');
    $('#ai-pres').textContent = '測試中…';
    try {
      const r = await api('testPlaces', {}, 30000);
      const why = r.code === 200 ? '地圖 Key 正常，可以查詢店家。'
        : r.code === 0 ? '後端沒有存到地圖 Key，請在上面貼上後按「儲存並測試」。'
        : /API_KEY_INVALID|not valid/i.test(r.reason + r.message) ? 'Google 認為這把 Key 不存在。請和另一個 App 用的 Key 比對開頭和結尾幾個字，不一樣就重貼一次。'
        : /SERVICE_DISABLED|not been used|disabled/i.test(r.reason + r.message) ? '這把 Key 所在的 Cloud 專案沒有啟用「Places API (New)」（另一個 App 可能用的是舊版 Places API）。到同一個專案的「API 和服務 → 程式庫」啟用 Places API (New)。'
        : /API_KEY_SERVICE_BLOCKED|blocked for this API/i.test(r.reason + r.message) ? 'Key 的「API 限制」沒有勾 Places API (New)。到憑證頁編輯這把 Key，把 Places API (New) 加進允許清單。'
        : /REFERRER|referer|IP_ADDRESS|ANDROID|IOS|blocked/i.test(r.reason + r.message) ? 'Key 設了「應用程式限制」（網站／IP／App），所以從 Google 伺服器呼叫會被擋。另一個 App 可以用是因為它從瀏覽器或手機呼叫。建議另外建一把「應用程式限制：無」、只開 Places API (New) 的 Key 給這個 App 用。'
        : /ACCESS_DENIED|Permission denied/i.test(r.reason + r.message) ? 'Key 本身沒問題，但它所在的專案還不能用 Places API (New)：請在同一個專案啟用「Places API (New)」，並確認這把 Key 的「API 限制」有勾它；專案也要綁帳單。'
        : /BILLING|billing/i.test(r.reason + r.message) ? '專案沒有綁定帳單帳戶。' : '請把下面的訊息傳給我判斷。';
      $('#ai-pres').innerHTML = `<b>${r.code === 200 ? '✓ ' : ''}${esc(why)}</b><br><span class="faint">HTTP ${r.code}・${esc(r.reason || '')} ${esc(r.message || '')}<br>Key：${esc(r.head)}…${esc(r.tail)}（${r.len} 字${r.dirty ? `，原本存的有 ${r.rawLen - r.len} 個多餘字元，已自動忽略` : ''}）</span>`;
    } catch (e) { $('#ai-pres').textContent = '測試失敗：' + e.message + '（如果顯示不認得的動作，請先更新 Code.gs）'; }
  };
  if ($('#ai-placesClr')) $('#ai-placesClr').onclick = async () => {
    if (!await askConfirm('清除地圖 Key？之後查詢店家會改用 AI 搜尋。')) return;
    try { await api('saveSettings', { settings: { placesKey: '__clear' } }); if (S.meta.settings) S.meta.settings.hasPlacesKey = false; await persist('meta'); toast('已清除地圖 Key'); openSettings('ai'); }
    catch (e) { toast('清除失敗：' + e.message, 4000); }
  };
  $('#p-queue').checked = !!S.prefs.queuePhotos;
  renderAccMgr();
  $('#ms-day').innerHTML = Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}" ${i + 1 === monthStartDay() ? 'selected' : ''}>${i + 1} 日</option>`).join('');
  $('#p-recNoAI').checked = recNoAI();
  $('#ms-shift').checked = monthShift(); renderMsPreview(); renderBudgetPane();
  renderCatMgr(); fillSetNav();
  const wasOpen = $('#sh-set').classList.contains('on');
  openSheet('set');
  if (arg && typeof arg === 'object' && arg.edit) return editAccountPane(arg.edit);
  if (arg && typeof arg === 'object' && arg.newAcc != null) return newAccountPane(arg.newAcc);
  const pane = arg === true ? 'acc' : typeof arg === 'string' ? arg : (wasOpen ? S.setPane : null);
  if (pane && pane !== 'dyn') showPane(pane);
  else if (setWide()) showPane(S.setPane && S.setPane !== 'dyn' ? S.setPane : 'conn');
  else showPane(null);
}
// ---- 帳戶編輯（改名、標籤、餘額、刪除）
function editAccountPane(name) {
  const a = S.meta.accounts.find(x => x.name === name); if (!a) return;
  const bal = balances().list.find(x => x.name === name);
  const n = S.txs.filter(t => t.account === name || t.toAccount === name).length;
  showDyn(name, `
    <div class="form-group">
      <div class="frow"><label>名稱</label><input id="ae-name" value="${esc(a.name)}"></div>
      <div class="frow"><label>標籤</label><select id="ae-type">${typeOptions(a.type)}</select></div>
      <div class="frow"><label>幣別</label><select id="ae-cur" ${n ? 'disabled' : ''}><option value="JPY" ${a.currency !== 'TWD' ? 'selected' : ''}>日圓 JPY</option><option value="TWD" ${a.currency === 'TWD' ? 'selected' : ''}>台幣 TWD</option></select></div>
      <div class="frow"><label>目前餘額</label><input id="ae-bal" inputmode="decimal" value="${Math.round(bal.balance * 100) / 100}"></div>
      <div class="frow"><label>地區</label><select id="ae-reg"><option value="">自動（${accRegion(Object.assign({}, a, { name: '\u0000' })) === 'tw' ? '台灣' : '日本'}）</option><option value="jp" ${(S.prefs.accRegion || {})[a.name] === 'jp' ? 'selected' : ''}>日本</option><option value="tw" ${(S.prefs.accRegion || {})[a.name] === 'tw' ? 'selected' : ''}>台灣</option></select></div>
    </div>
    <div id="ae-loanBox" class="${a.type === '貸款' ? '' : 'hidden'}">${loanFormHtml(a.name, bal.balance)}</div>
    <div id="ae-cardBox" class="${a.type === '信用卡' ? '' : 'hidden'}">
      <div class="set-h">信用卡</div>
      <div class="form-group">
        <div class="frow"><label>常見卡片</label><select id="ae-preset"><option value="">手動設定</option><option value="31|27|1">楽天カード・PayPayカード（月底結帳、翌月 27 日扣款）</option><option value="15|10|1">三井住友カード（15 日結帳、翌月 10 日扣款）</option><option value="31|26|1">三井住友カード（月底結帳、翌月 26 日扣款）</option><option value="27|27|1">エポスカード（27 日結帳、翌月 27 日扣款）</option><option value="10|2|1">イオンカード（10 日結帳、翌月 2 日扣款）</option><option value="15|10|1">JCB カード（15 日結帳、翌月 10 日扣款）</option></select></div>
        <div class="frow"><label>結帳日</label><select id="ae-close"><option value="0">未設定（用記帳區間）</option>${Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}" ${closeDayOf(a) === i + 1 ? 'selected' : ''}>每月 ${i + 1} 日</option>`).join('')}<option value="31" ${closeDayOf(a) === 31 ? 'selected' : ''}>每月月底</option></select></div>
        <div class="frow"><label>扣款日</label><select id="ae-pay"><option value="0">未設定</option>${Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}" ${payDayOf(a) === i + 1 ? 'selected' : ''}>${i + 1} 日</option>`).join('')}<option value="31" ${payDayOf(a) === 31 ? 'selected' : ''}>月底</option></select><select id="ae-payMon" style="flex:none;width:auto"><option value="1">翌月</option><option value="2" ${payMonOf(a) === 2 ? 'selected' : ''}>翌々月</option></select></div>
        <div class="frow"><label id="ae-limLbl">信用額度${wantsTwd(a) && a.currency === 'JPY' ? '（台幣）' : ''}</label><input id="ae-limit" inputmode="numeric" placeholder="例：${wantsTwd(a) && a.currency === 'JPY' ? '200000' : '500000'}" value="${Number(a.limit) || ''}"></div>
      </div>
      <div class="sec-note">日本的卡請設定結帳日與扣款日：首頁會顯示下一次的繳款金額（例：10 月消費在 11/27 扣款），以及可用額度＝總額度 − 還沒扣款的帳單 − 之後的分期。各家規則以卡片 App 或會員網站為準。</div>
    </div>
    <div class="set-h">收據自動對應</div>
    <div class="form-group">
      <div class="frow" id="ae-l4Row"><label>卡號末 4 碼</label><div class="tagbox" id="ae-l4" data-kind="l4"></div></div>
      <div class="frow"><label>付款方式</label><div class="tagbox" id="ae-keys" data-kind="key"></div></div>
    </div>
    <div class="sec-note">收據上印的卡號末 4 碼或付款方式（例：楽天ペイ、iD、Apple Pay）符合時，AI 辨識會自動記到這個帳戶，都可以加好幾組。${builtinKeys(a).length ? '灰色的是內建關鍵字。' : ''}</div>
    <div id="ae-twdBox" class="${(a.currency || 'JPY') === 'JPY' ? '' : 'hidden'}">
      <div class="form-group"><div class="frow"><div class="grow">台灣發行的卡<small>日圓消費旁邊備註當天匯率換算的台幣</small></div><label class="switch"><input type="checkbox" id="ae-twd" ${wantsTwd(a) ? 'checked' : ''}><span></span></label></div>
        <div class="frow" id="ae-dispRow"><label>顯示幣別</label><select id="ae-disp"><option value="">日圓（記帳用的金額）</option><option value="TWD" ${dispCur(a) === 'TWD' ? 'selected' : ''}>台幣（依消費日匯率換算）</option></select></div></div>
      <div class="sec-note">選台幣時，首頁、帳戶明細、本期已使用與額度都用台幣顯示，每筆依消費日當天匯率換算；記帳仍然用日幣。台灣的卡信用額度請填台幣。</div>
    </div>
    <div class="sec-note">改餘額會調整期初餘額，讓目前餘額等於你輸入的數字（校正）。${a.type === '信用卡' ? '信用卡請填未繳金額的負數。' : ''}${n ? '<br>這個帳戶有 ' + n + ' 筆紀錄，改名稱時紀錄會一起更新。' : ''}</div>
    <button class="btn" id="ae-save">${icon('check')}儲存</button>
    <div class="form-group" style="margin-top:16px"><button class="acc-row" id="ae-view"><span class="acc-ic">${icon('doc')}</span><span class="nm"><b>查看明細</b><small>${n} 筆紀錄</small></span><span class="chev">›</span></button></div>
    <button class="btn danger" id="ae-del" style="margin-top:8px">${icon('trash')}刪除帳戶</button>`, 'acc');
  $('#ae-type').onchange = async e => {
    if (e.target.value === '__new') { const t = await addTag(); $('#ae-type').innerHTML = typeOptions(t || a.type); }
    $('#ae-cardBox').classList.toggle('hidden', $('#ae-type').value !== '信用卡');
    $('#ae-loanBox').classList.toggle('hidden', $('#ae-type').value !== '貸款');
  };
  bindLoanForm();
  $('#ae-cur').onchange = () => $('#ae-twdBox').classList.toggle('hidden', $('#ae-cur').value !== 'JPY');
  tagBox($('#ae-l4'), last4Of(a), [], v => /^\d{4}$/.test(v) ? v : (toast('請輸入 4 位數字'), null), '例：1234');
  tagBox($('#ae-keys'), splitTags(a.payKeys), builtinKeys(a), v => v.slice(0, 30), '例：楽天ペイ');
  $('#ae-preset').onchange = () => { const v = $('#ae-preset').value; if (!v) return; const [c, p, m] = v.split('|'); $('#ae-close').value = c; $('#ae-pay').value = p; $('#ae-payMon').value = m; };
  const updDisp = () => { $('#ae-dispRow').classList.toggle('hidden', !$('#ae-twd').checked); $('#ae-limLbl').textContent = '信用額度' + ($('#ae-twd').checked && $('#ae-cur').value === 'JPY' ? '（台幣）' : ''); };
  $('#ae-twd').onchange = updDisp; updDisp();
  $('#ae-save').onclick = () => saveAccountEdit(name);
  $('#ae-view').onclick = () => { closeSheet('set'); setTimeout(() => openAccount(name), 150); };
  $('#ae-del').onclick = () => deleteAccountPane(name);
}
async function renameLocal(from, to) {
  S.meta.accounts.forEach(a => { if (a.name === from) a.name = to; });
  for (const t of await DB.all('tx')) {
    let ch = false;
    if (t.account === from) { t.account = to; ch = true; }
    if (t.toAccount === from) { t.toAccount = to; ch = true; }
    if (ch) await DB.put('tx', t);
  }
  Object.keys(S.prefs.lastAcc || {}).forEach(k => { if (S.prefs.lastAcc[k] === from) S.prefs.lastAcc[k] = to; });
  await persist('prefs');
}
async function saveAccountEdit(name) {
  const a = S.meta.accounts.find(x => x.name === name); if (!a) return;
  const nn = $('#ae-name').value.trim(), type = $('#ae-type').value, cur = $('#ae-cur').value;
  if (!nn) return toast('名稱不可空白');
  if (nn !== name && S.meta.accounts.some(x => x.name === nn)) return toast('已有同名帳戶');
  const actual = parseAmt($('#ae-bal').value);
  if (isNaN(actual)) return toast('餘額格式錯誤');
  const before = balances().list.find(x => x.name === name).balance;
  if (nn !== name) { await renameLocal(name, nn); await DB.put('ops', { op: 'accountRename', from: name, to: nn }); }
  a.type = type; if (!$('#ae-cur').disabled) a.currency = cur;
  if (Math.abs(actual - before) > 0.005 && type !== '貸款') a.initial = Math.round(((Number(a.initial) || 0) + actual - before) * 100) / 100;
  const limit = parseAmt($('#ae-limit').value);
  // 地區（同步到其他裝置）
  const reg = $('#ae-reg').value; S.prefs.accRegion = Object.assign({}, S.prefs.accRegion || {}); delete S.prefs.accRegion[name];
  if (reg) S.prefs.accRegion[nn] = reg;
  let loanChanged = false;
  if (type === '貸款') {
    const L = readLoanForm(); if (L.error) return toast(L.error);
    const old = loanOf(name);
    S.prefs.loans = Object.assign({}, S.prefs.loans || {}); delete S.prefs.loans[name];
    if (L.principal > 0) {
      // 貸款條件有改：基準日之後自動記的還款刪掉，依新條件重算；帳戶餘額＝基準日當天的 −剩餘本金，再扣掉之後每期還的本金
      const keys = ['principal', 'periods', 'rate', 'graceEnd', 'method', 'payDay', 'asOf'];
      const changed = !old || keys.some(k => String(old[k] == null ? '' : old[k]) !== String(L[k] == null ? '' : L[k]));
      S.prefs.loans[nn] = L; loanChanged = true;
      if (changed) {
        const auto = S.txs.filter(t => /^LN[PI]/.test(t.id) && t.source === '貸款自動' && t.date > L.asOf && (t.toAccount === name || (t.note || '').indexOf(name + ' ') === 0));
        for (const t of auto) await localDeleteTx(t.id);
        // 基準日（含）以前進出這個貸款帳戶的金額
        const flow = S.txs.filter(t => t.date <= L.asOf && !auto.includes(t)).reduce((s2, t) => {
          if (t.type === '振替' && t.toAccount === name) return s2 + (Number(t.toAmount) || Number(t.original) || 0);
          if (t.account === name) return s2 + (t.type === '收入' ? 1 : -1) * (Number(t.original) || 0);
          return s2;
        }, 0);
        a.initial = Math.round((-L.principal - flow) * 100) / 100;
        $('#ae-bal').value = -L.principal;
        if (auto.length) setTimeout(() => toast(`依新設定重算 ${L.asOf.replace(/-/g, '/')} 之後的自動還款（原本 ${auto.length} 筆）`, 3500), 800);
      }
    }
  }
  await persist('prefs');
  await DB.put('ops', { op: 'settings', settings: { accRegion: S.prefs.accRegion, loans: S.prefs.loans || {} } });
  if (type === '信用卡') { a.closeDay = Number($('#ae-close').value) || 0; a.limit = limit > 0 ? Math.round(limit) : 0; a.payDay = Number($('#ae-pay').value) || 0; a.payMonth = Number($('#ae-payMon').value) === 2 ? 2 : 1; }
  // 台幣換算：和預設（名稱含 Richart）一樣就不另外記
  const twdWant = a.currency === 'JPY' && $('#ae-twd').checked;
  const twdDef = a.currency === 'JPY' && /richart/i.test(nn);
  a.showTwd = twdWant === twdDef ? '' : twdWant ? '1' : '0';
  a.dispCur = twdWant && $('#ae-disp').value === 'TWD' ? 'TWD' : '';
  a.last4 = tagVals($('#ae-l4')).join(',');
  a.payKeys = tagVals($('#ae-keys')).join(',');
  S.prefs.accCur = S.prefs.accCur || {}; S.prefs.accCur[nn] = a.dispCur; persist('prefs');
  await persist('meta');
  await DB.put('ops', { op: 'accountUpdate', account: { name: nn, type: a.type, initial: a.initial, closeDay: a.closeDay || 0, limit: a.limit || 0, showTwd: a.showTwd, dispCur: a.dispCur, payDay: a.payDay || 0, payMonth: a.payMonth || 1, last4: a.last4, payKeys: a.payKeys } });
  await reload();
  toast('✓ 已儲存'); renderPage(); renderSync(); sync();
  renderAccMgr(); fillSetNav(); editAccountPane(nn);
  if (wantsTwd(a)) setTimeout(fillTwdAll, 500);
  if (loanChanged) setTimeout(runLoans, 300);
}
/** 貸款設定表單 */
/** 房貸扣款帳戶的選項：台灣的帳戶排前面，其他帳戶也可以選 */
function loanPayOpts(sel) {
  const all = visibleAccounts().filter(a => a.type !== '貸款' && a.type !== '信用卡');
  const tw = all.filter(a => accRegion(a) === 'tw'), jp = all.filter(a => accRegion(a) !== 'tw');
  const o = a => `<option value="${esc(a.name)}" ${a.name === sel ? 'selected' : ''}>${esc(a.name)}</option>`;
  return `<option value="">不自動記帳</option>${tw.length ? `<optgroup label="台灣">${tw.map(o).join('')}</optgroup>` : ''}${jp.length ? `<optgroup label="日本">${jp.map(o).join('')}</optgroup>` : ''}`
    + (sel && !all.some(a => a.name === sel) ? `<option value="${esc(sel)}" selected>${esc(sel)}</option>` : '');
}
/** 改房貸的扣款帳戶：之前自動記的還款可以一起移到新帳戶 */
async function setLoanPayFrom(name, acc) {
  const L = loanOf(name); if (!L) return;
  const old = L.payFrom || '';
  if (old === acc) return;
  const done = S.txs.filter(t => /^LN[PI]/.test(t.id) && t.source === '貸款自動' && (t.toAccount === name || (t.note || '').indexOf(name + ' ') === 0));
  let move = false;
  if (old && acc && done.length) move = await askConfirm(`之前已經自動記了 ${done.length} 筆「${name}」的還款（從 ${old} 扣）。\n要一起改成從 ${acc} 扣嗎？`, { ok: '一起改', cancel: '只改之後的' });
  S.prefs.loans = Object.assign({}, S.prefs.loans || {});
  S.prefs.loans[name] = Object.assign({}, L, { payFrom: acc });
  await persist('prefs');
  await DB.put('ops', { op: 'settings', settings: { loans: S.prefs.loans } });
  if (move) for (const t of done) await localSaveTx(Object.assign({}, t, { account: acc }), true);
  await runLoans();
  await reload(); renderPage(); renderSync(); sync();
  toast(acc ? `扣款帳戶改成 ${acc}${move ? `，之前的 ${done.length} 筆也一起改了` : ''}` : '已關閉自動記帳');
}
function loanFormHtml(name, bal) {
  const L = loanOf(name) || {};
  return `<div class="set-h">貸款</div>
    <div class="form-group">
      <div class="frow"><label>剩餘本金</label><input id="ln-p" inputmode="numeric" placeholder="例：3200000" value="${L.principal || (bal < 0 ? Math.round(-bal) : '')}"></div>
      <div class="frow"><label>本金基準日</label><input type="date" id="ln-a" value="${L.asOf || today()}" max="${today()}"></div>
      <div class="frow"><label>剩餘期數</label><input id="ln-n" inputmode="numeric" placeholder="含寬限期，例：240" value="${L.periods || ''}"></div>
      <div class="frow"><label>年利率 %</label><input id="ln-r" inputmode="decimal" placeholder="例：2.185" value="${L.rate != null ? L.rate : ''}"></div>
      <div class="frow"><label>寬限期到期日</label><input type="date" id="ln-g" value="${L.graceEnd || ''}"></div>
      <div class="frow"><label>還款方式</label><select id="ln-m">${Object.entries(LOAN_METHODS).map(([k, v]) => `<option value="${k}" ${k === (L.method || 'equal') ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="frow"><label>每月扣款日</label><select id="ln-d">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${i + 1 === (Number(L.payDay) || 10) ? 'selected' : ''}>${i + 1} 日</option>`).join('')}</select></div>
      <div class="frow"><label>扣款帳戶</label><select id="ln-f">${loanPayOpts(L.payFrom)}</select></div>
    </div>
    <div class="card" id="ln-prev"></div>
    <div class="sec-note">「剩餘本金」填銀行上寫的金額，「本金基準日」填那個金額是哪一天的（例如上次扣款後的日期）。改了任何一項，基準日之後已自動記的還款都會依新設定重算。寬限期內每月只繳利息；寬限期結束後，依剩餘期數攤還本金。選了扣款帳戶，每期扣款日會自動記帳：本金從扣款帳戶轉到貸款（貸款餘額變少），利息記成支出。剩餘本金有修改時，會從今天重新計算。</div>`;
}
function readLoanForm() {
  const p = parseAmt($('#ln-p').value), n = parseInt($('#ln-n').value), r = parseFloat($('#ln-r').value);
  if (!(p > 0)) return { principal: 0 };
  if (!(n > 0)) return { error: '請填剩餘期數' };
  if (!(r >= 0)) return { error: '請填年利率' };
  const a = $('#ln-a') && $('#ln-a').value && $('#ln-a').value <= today() ? $('#ln-a').value : today();
  return { principal: Math.round(p), periods: n, rate: r, graceEnd: $('#ln-g').value || '', method: $('#ln-m').value, payDay: Number($('#ln-d').value) || 10, payFrom: $('#ln-f').value || '', asOf: a };
}
function bindLoanForm() {
  if (!$('#ln-p')) return;
  const upd = () => {
    const L = readLoanForm(), el = $('#ln-prev');
    if (!L.principal || L.error) { el.innerHTML = `<div class="hint" style="margin:0">${L.error || '填入剩餘本金、期數、利率後，這裡會算出每月還款。'}</div>`; return; }
    L.asOf = today();
    const sc = loanSchedule(L), g = sc.filter(x => x.grace), after = sc.find(x => !x.grace);
    el.innerHTML = `${g.length ? `<div class="stat-row"><span>寬限期（${g.length} 期）每月只繳利息</span><b class="num">${money(g[0].pay, 'TWD')}</b></div>` : ''}
      ${after ? `<div class="stat-row"><span>${g.length ? '寬限期後' : ''}每月還款${L.method === 'principal' ? '（第一期，之後遞減）' : ''}</span><b class="num">${money(after.pay, 'TWD')}</b></div>` : ''}
      <div class="stat-row"><span>預計還清</span><b class="num">${sc.length ? sc[sc.length - 1].date.replace(/-/g, '/') : '—'}</b></div>
      <div class="stat-row"><span>剩下的利息合計</span><b class="num">${money(sc.reduce((a, x) => a + x.interest, 0), 'TWD')}</b></div>
      <details><summary class="link" style="cursor:pointer;margin-top:6px">看前 12 期</summary>${sc.slice(0, 12).map(x => `<div class="stat-row" style="font-size:13px"><span>${x.date.slice(2).replace(/-/g, '/')}</span><span class="num">本金 ${money(x.principal, 'TWD')}・利息 ${money(x.interest, 'TWD')}・<b>${money(x.pay, 'TWD')}</b></span></div>`).join('')}</details>`;
  };
  ['#ln-p', '#ln-n', '#ln-r', '#ln-g', '#ln-m', '#ln-d'].forEach(k => { $(k).oninput = upd; $(k).onchange = upd; });
  upd();
}
function deleteAccountPane(name) {
  const n = S.txs.filter(t => t.account === name || t.toAccount === name).length;
  const others = S.meta.accounts.filter(x => x.name !== name);
  showDyn('刪除「' + name + '」', n ? `
    <div class="card"><b>這個帳戶還有 ${n} 筆紀錄</b><div class="sec-note" style="margin:6px 0 0">請選擇紀錄要怎麼處理：</div></div>
    <div class="set-h" style="margin-top:6px">移到其他帳戶後刪除（建議）</div>
    <div class="form-group"><div class="frow"><label>移到</label><select id="ad-to">${others.map(x => `<option value="${esc(x.name)}">${esc(x.name)}</option>`).join('')}</select></div></div>
    <button class="btn sec" id="ad-move">移轉 ${n} 筆紀錄並刪除帳戶</button>
    <div class="set-h">連同紀錄一起刪除</div>
    <button class="btn danger" id="ad-all">${icon('trash')}刪除帳戶和 ${n} 筆紀錄</button>
    <div class="sec-note" style="margin-top:8px">轉帳紀錄只要有一邊是這個帳戶，就會整筆刪除。試算表上的資料也會一起刪除，無法復原。</div>`
    : `<div class="card"><b>確定刪除帳戶「${esc(name)}」？</b><div class="sec-note" style="margin:6px 0 0">這個帳戶沒有任何紀錄。</div></div><button class="btn danger" id="ad-empty">${icon('trash')}刪除帳戶</button>`, 'acc');
  const done = async (msg) => { await reload(); toast(msg); renderPage(); renderSync(); sync(); renderAccMgr(); fillSetNav(); showPane('acc'); };
  if ($('#ad-empty')) $('#ad-empty').onclick = async () => {
    S.meta.accounts = S.meta.accounts.filter(x => x.name !== name); await persist('meta');
    await DB.put('ops', { op: 'accountDelete', name }); await done('已刪除帳戶');
  };
  if ($('#ad-move')) $('#ad-move').onclick = async () => {
    const to = $('#ad-to').value; if (!to) return;
    if (!await askConfirm(`把 ${n} 筆紀錄移到「${to}」，並刪除「${name}」？`)) return;
    for (const t of await DB.all('tx')) {
      let ch = false;
      if (t.account === name) { t.account = to; ch = true; }
      if (t.toAccount === name) { t.toAccount = to; ch = true; }
      if (ch) await DB.put('tx', t);
    }
    S.meta.accounts = S.meta.accounts.filter(x => x.name !== name); await persist('meta');
    await DB.put('ops', { op: 'accountDelete', name, moveTo: to }); await done(`✓ 已移轉到「${to}」並刪除帳戶`);
  };
  if ($('#ad-all')) $('#ad-all').onclick = async () => {
    if (!await askConfirm(`刪除「${name}」和 ${n} 筆紀錄？試算表上的資料也會刪除，無法復原。`)) return;
    for (const t of await DB.all('tx')) if (t.account === name || t.toAccount === name) await DB.del('tx', t.id);
    S.meta.accounts = S.meta.accounts.filter(x => x.name !== name); await persist('meta');
    await DB.put('ops', { op: 'accountDelete', name, deleteTx: true }); await done('已刪除帳戶與紀錄');
  };
}
function newAccountPane(tag) {
  showDyn('新增帳戶', `<div class="form-group">
      <div class="frow"><label>名稱</label><input id="na-name" placeholder="例：樂天卡、dポイント"></div>
      <div class="frow"><label>標籤</label><select id="na-type">${typeOptions(tag || '銀行')}</select></div>
      <div class="frow"><label>幣別</label><select id="na-cur"><option value="JPY">日圓 JPY</option><option value="TWD">台幣 TWD</option></select></div>
      <div class="frow"><label>目前餘額</label><input id="na-init" type="text" inputmode="decimal" placeholder="信用卡填未繳金額的負數"></div>
    </div><div class="sec-note">Point卡請填點數換算的金額（1 點 = 1 日圓就直接填點數）。</div>
    <button class="btn" id="na-add">${icon('check')}新增帳戶</button>`, 'acc');
  $('#na-type').onchange = async e => { if (e.target.value !== '__new') return; const t = await addTag(); $('#na-type').innerHTML = typeOptions(t || '銀行'); };
  $('#na-add').onclick = addAccount;
  setTimeout(() => $('#na-name').focus(), 300);
}
async function testConn() {
  const candidate = { url: $('#c-url').value.trim(), token: $('#c-token').value.trim() };
  if (!candidate.url || !candidate.token) return toast('請填寫 API 網址與連線碼');
  busy(true, '連線中…');
  try {
    const previous = S.conn;
    const switching = previous.url && (previous.url !== candidate.url || previous.token !== candidate.token);
    await api('ping', {}, 30000, candidate);
    if (S.syncing || S.conn !== previous) throw new Error('帳本正在同步或連線已變更，請稍後再試');
    if (switching && ((await DB.all('ops')).length || (await DB.all('photos')).length || (await DB.all('drafts')).length)) {
      // 重新產生連線碼時，舊連線可能已無法同步。只讀取候選帳本，確認身分後才允許上傳。
      const currentSheet = S.meta.sheetUrl;
      const target = currentSheet && await api('pull', {}, 90000, candidate);
      if (!currentSheet || target?.sheetUrl !== currentSheet) {
        throw new Error('無法確認是原帳本，請先完成同步並處理照片及草稿');
      }
    }
    if (S.syncing || S.conn !== previous) throw new Error('請稍後再試');
    await DB.put('kv', candidate, 'conn');
    S.conn = candidate;
    busy(false);
    await sync(true);
    try { S.reports = await api('reports'); persist('reports'); } catch (e) {}
    openSettings();
  } catch (e) { busy(false); toast('連線失敗：' + e.message, 5000); $('#c-state').textContent = '連線失敗：' + e.message; }
}
async function saveAI() {
  if (!canOnline()) return toast('需要連線才能儲存 AI 設定');
  busy(true, '儲存中…');
  try {
    const s = await api('saveSettings', { settings: { provider: $('#ai-prov').value, apiKey: $('#ai-key').value, model: $('#ai-model').value.trim(), placesKey: $('#ai-places').value, emailReports: $('#ai-email').checked } });
    S.meta.settings = s; await persist('meta');
    $('#ai-key').value = ''; $('#ai-places').value = '';
    toast('✓ 已儲存，開始測試…'); busy(false); closeSheet('set'); return runDiag();
  } catch (e) { toast(e.message, 4000); }
  busy(false);
}
async function addAccount() {
  const name = $('#na-name').value.trim();
  if (!name) return toast('請輸入帳戶名稱');
  if (S.meta.accounts.some(a => a.name === name)) return toast('名稱已存在');
  const a = { name, type: $('#na-type').value, currency: $('#na-cur').value, initial: parseAmt($('#na-init').value) || 0 };
  S.meta.accounts.push(a); await persist('meta');
  await DB.put('ops', { op: 'account', account: a }); await reload();
  $('#na-name').value = ''; $('#na-init').value = '';
  toast('✓ 已新增帳戶'); renderPage(); sync(); renderAccMgr(); fillSetNav();
  if (a.type === '貸款') editAccountPane(name); else showPane('acc');
}
