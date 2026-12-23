// IKURAですか — 事件綁定與啟動
// （由 app.js 拆分；檔案依 index.html 的順序載入，彼此共用全域函式）
'use strict';
// ---------- 事件 ----------
function bind() {
  renderDock();
  $('#tabbar').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab === S.page) { if (b.dataset.tab === 'home') goHome(); else scrollTo({ top: 0, behavior: 'smooth' }); return; }
    go(b.dataset.tab);
  };
  $('#aiFab').onclick = () => {
    if (fabLong) { fabLong = false; return; }
    if (S.page === 'inv') return openLot({ type: (S.inv.lots || []).length ? '買入' : '持股' }, true);
    if (S.page === 'car') return openEntry({ type: '支出', category: cats('支出').some(c => c.name === '汽車') ? '汽車' : undefined, sub: '加油' });
    aiMenu();
  };
  $('#verLbl').textContent = 'IKURAですか v' + APP_VER;
  updateFab();
  placeRecent(); try { matchMedia('(min-width: 700px)').addEventListener('change', placeRecent); } catch (e) {}
  bindHScroll();
  bindFab(); bindSwipePages();
  $$('[data-goto]').forEach(b => b.onclick = () => {
    if (b.dataset.goto === 'list' && b.closest('#recentWrap')) {
      S.listMonth = cycleKey(RT()[0]?.date || today());
      S.listQ = S.listAcc = '';
      S.listFilter = '全部';
      $$('#l-chips .chip[data-f]').forEach(x => x.classList.toggle('on', x.dataset.f === '全部'));
    }
    go(b.dataset.goto);
  });
  $$('[data-close]').forEach(b => b.onclick = () => closeSheet(b.dataset.close));
  ['entry', 'store', 'detail', 'set', 'acc', 'trip'].forEach(n => $('#scrim-' + n).onclick = () => closeSheet(n));
  $('#btnSettings').onclick = () => openSettings();
  $$('#regSeg [data-reg]').forEach(b => b.onclick = () => setRegion(b.dataset.reg));
  $('#lnkAccMgr').onclick = () => openSettings(true);
  $('#syncPill').onclick = () => S.conn.url ? sync(true) : openSettings();
  $$('.quick button').forEach(b => b.onclick = () => {
    const q = b.dataset.q;
    if (q === 'scan') startScan();
    if (q === 'manual') openEntry();
    if (q === 'xfer') openEntry({ type: '振替' });
    if (q === 'atm') openEntry({ type: '振替', category: '提款' });
    if (q === 'card') openEntry({ type: '振替', category: '信用卡繳費' });
  });
  // 記帳
  $('#e-type').onclick = e => { const b = e.target.closest('button'); if (b) setType(b.dataset.t); };
  $('#e-cur').onclick = () => setCurrency(E.currency === 'JPY' ? 'TWD' : 'JPY');
  $('#e-amount').oninput = onAmountInput;
  // 有選 10%／8% 時，點金額欄會顯示稅前金額（全選方便直接改），離開欄位後再顯示含稅總額
  $('#e-amount').onfocus = () => { if (E.type === '支出' && E.tax !== 'in' && !hasItemAmounts()) { $('#e-amount').value = E.taxBase || ''; setTimeout(() => $('#e-amount').select(), 0); } };
  $('#e-amount').onblur = () => { if (E.type === '支出' && E.tax !== 'in' && !hasItemAmounts()) applyTotals(); };
  $$('#e-tax [data-tx]').forEach(b => b.onclick = () => onTaxBtn(b.dataset.tx));
  $('#e-inst').onchange = updInst;
  $('#l-q').oninput = onSearchInput;
  $$('#l-view [data-lv]').forEach(b => b.onclick = () => { S.listView = b.dataset.lv; S.prefs.listView = S.listView; persist('prefs'); renderList(); });
  $('#l-q').onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); $('#l-q').value = ''; onSearchInput(); $('#l-q').blur(); } if (e.key === 'Enter') $('#l-q').blur(); };
  $('#l-qx').onclick = () => { $('#l-q').value = ''; onSearchInput(); $('#l-q').focus(); };
  $('#btnSearch').onclick = focusSearch;
  $('#drill-back').onclick = drillBack;
  $('#scrim-drill').onclick = () => closeSheet('drill');
  $('#e-date').onchange = () => { updateConv(); if ($('#e-trip').checked && $('#e-tripSel').value !== '__new') fillTripSel($('#e-tripSel').value); };
  $('#e-trip').onchange = onTripChange;
  $('#e-tripSel').onchange = onTripSel;
  $('#e-daily').onchange = () => { E.dailyTouched = true; onDailyChange(); };
  $('#e-px').onchange = () => { E.px = $('#e-px').checked; $('#e-pxRow').classList.toggle('on', E.px); $('#e-dailyRow').classList.toggle('hidden', E.px || E.type === '振替' || $('#e-trip').checked); $$('#e-items .i-p').forEach(b => b.classList.toggle('dim', E.px)); renderSplit(); updateMoreSum(); };
  $('#e-sub').oninput = onCatChange;
  $('#e-subSel').onchange = async () => {
    const sel = $('#e-subSel');
    if (sel.value === '__new') { const v = await askNewSub(E.category); if (v) $('#e-sub').value = v; fillSubList(); }
    else $('#e-sub').value = sel.value;
    onCatChange();
  };
  $('#e-unit').oninput = () => fuelCalc('unit'); $('#e-liters').oninput = () => fuelCalc('liters'); $('#e-odo').oninput = () => fuelCalc('odo');
  $$('[data-car]').forEach(b => b.onclick = () => openEntry({ type: '支出', category: cats('支出').some(c => c.name === '汽車') ? '汽車' : undefined, sub: b.dataset.car }));
  $('#c-range').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.carRange = b.dataset.r; renderCar(); };
  $('#a-seg').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'rep') return go('rep'); S.anaMode = b.dataset.a; if (S.anaMode === 'furu') ensureFuruCat(); renderAna(); };
  $$('[data-goana]').forEach(b => b.onclick = () => { S.anaMode = b.dataset.goana; go('ana'); });
  $('#rec-btn').onclick = () => { closeSheet('set'); startReconcile(); };
  $('#f-stmt').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) onStatementFile(f); };
  $('#e-acc').onchange = onAccChange; $('#e-to').onchange = onAccChange;
  $('#e-cam').onclick = startScan;
  $('#f-cam').onchange = onCam;
  $('#f-pick').onchange = onPhoto;
  $$('[data-act]').forEach(b => b.onclick = () => {
    const a = b.dataset.act;
    if (a === 'new') openEntry(); if (a === 'scan') startScan(); if (a === 'ai') aiMenu(); if (a === 'settings') openSettings();
  });
  $$('.side-nav [data-tab]').forEach(b => b.onclick = () => go(b.dataset.tab));
  // 拖曳 / 貼上收據（iPad 分割畫面、Mac）
  let dragN = 0;
  const hasFile = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  window.addEventListener('dragenter', e => { if (!hasFile(e)) return; e.preventDefault(); dragN++; $('#dropZone').classList.add('on'); });
  window.addEventListener('dragover', e => { if (hasFile(e)) e.preventDefault(); });
  window.addEventListener('dragleave', e => { if (!hasFile(e)) return; if (--dragN <= 0) { dragN = 0; $('#dropZone').classList.remove('on'); } });
  window.addEventListener('drop', e => {
    if (!hasFile(e)) return;
    e.preventDefault(); dragN = 0; $('#dropZone').classList.remove('on');
    const fs = [...e.dataTransfer.files].filter(x => /^image\/|application\/pdf/.test(x.type));
    if (fs.length) handleReceiptFiles(fs); else toast('請拖曳收據圖片或 PDF');
  });
  document.addEventListener('paste', e => {
    const its = [...(e.clipboardData ? e.clipboardData.items : [])].filter(x => x.kind === 'file' && /^image\/|application\/pdf/.test(x.type));
    if (!its.length) return;
    e.preventDefault(); hideClipPill(); S.pickAcc = ''; handleReceiptFiles(its.map(x => x.getAsFile()));
  });
  // 鍵盤快捷鍵（Mac、iPad 外接鍵盤）
  document.addEventListener('keydown', e => {
    const open = ['store', 'detail', 'entry', 'set', 'acc', 'drill'].filter(n => $('#sh-' + n).classList.contains('on'));
    if (e.key === 'Escape') { if (open.length) { e.preventDefault(); closeSheet(open[0]); } return; }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && open[0] === 'entry') { e.preventDefault(); saveEntry(); return; }
    if ((e.metaKey || e.ctrlKey) && e.key === ',') { e.preventDefault(); openSettings(); return; }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f' && !open.length) { e.preventDefault(); focusSearch(); return; }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
    if (typing || e.metaKey || e.ctrlKey || e.altKey || open.length) return;
    const k = e.key.toLowerCase();
    if (k === '/' ) { e.preventDefault(); focusSearch(); }
    else if (k === 'n' || k === '+') { e.preventDefault(); openEntry(); }
    else if (k === 'r') { e.preventDefault(); startScan(); }
    else if (k === 's') sync(true);
    else if ('123456'.includes(k) && k) go(['home', 'list', 'ana', 'rep', 'car', 'inv'][Number(k) - 1]);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const n = e.key === 'ArrowLeft' ? -1 : 1;
      if (S.page === 'list') { S.listMonth = addMonths(S.listMonth, n); renderList(); }
      if (S.page === 'ana') { S.anaMonth = addMonths(S.anaMonth, n); renderAna(); }
      if (S.page === 'rep') $(`[data-rmv="${n}"]`).click();
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') && S.page === 'list' && isWide()) {
      const rows = $$('#l-list .tx'); if (!rows.length) return;
      e.preventDefault();
      let i = rows.findIndex(b => b.dataset.id === S.selTx);
      if (e.key === 'Enter') { const t = S.txs.find(x => x.id === S.selTx); if (t) openEntry({ tx: t }); return; }
      i = Math.max(0, Math.min(rows.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
      openDetail(rows[i].dataset.id); rows[i].scrollIntoView({ block: 'nearest' });
    }
  });
  $('#e-addItem').onclick = () => addItemRow();
  $('#e-save').onclick = saveEntry;
  $('#e-later').onclick = () => draftLater();
  $('#e-del').onclick = async () => {
    if (!E.editId) return;
    const keep = JSON.parse(JSON.stringify(S.txs.find(x => x.id === E.editId) || {}));
    await localDeleteTx(E.editId); closeSheet('entry'); S.selTx = null; renderPage(); renderSync(); sync();
    if (keep.id) toastAct('已刪除', '復原', async () => { await localSaveTx(keep, false); renderPage(); renderSync(); sync(); toast('已復原'); });
  };
  $('#e-storeSearch').onclick = openStoreSearch;
  $('#e-store').oninput = showStoreExtra;
  $('#e-store').onchange = () => {
    const s = (S.meta.stores || []).find(x => x.name === $('#e-store').value.trim());
    if (s) { if (!$('#e-addr').value) $('#e-addr').value = s.address || ''; if (!$('#e-phone').value) $('#e-phone').value = s.phone || ''; }
  };
  // 店家
  let sqT;
  $('#s-q').oninput = () => { clearTimeout(sqT); sqT = setTimeout(() => renderStoreLocal(), 120); };
  $('#s-q').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); searchOnline(); } };
  $('#s-near').onchange = () => { S.prefs.near = $('#s-near').checked; persist('prefs'); };
  // 明細
  $$('[data-mv]').forEach(b => b.onclick = () => { S.listMonth = addMonths(S.listMonth, Number(b.dataset.mv)); renderList(); });
  $('#l-chips').onclick = e => {
    const b = e.target.closest('.chip[data-f]'); if (!b) return;
    S.listFilter = b.dataset.f; $$('#l-chips .chip[data-f]').forEach(x => x.classList.toggle('on', x === b)); renderList();
  };
  $('#l-acc').onchange = e => { S.listAcc = e.target.value; renderList(); };
  $$('[data-amv]').forEach(b => b.onclick = () => { S.anaMonth = addMonths(S.anaMonth, Number(b.dataset.amv)); renderAna(); });
  // 報告
  $('#r-seg').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    S.rType = b.dataset.r; S.rRef = today(); $$('#r-seg button').forEach(x => x.classList.toggle('on', x === b));
    $('#r-out').innerHTML = ''; renderRep();
  };
  $$('[data-rmv]').forEach(b => b.onclick = () => {
    const n = Number(b.dataset.rmv);
    S.rRef = S.rType === 'week' ? addDays(S.rRef, 7 * n) : cycleRange(addMonths(cycleKey(S.rRef), n)).from;
    $('#r-out').innerHTML = ''; renderRep();
  });
  $('#r-gen').onclick = genReport;
  // 設定
  $('#c-test').onclick = testConn;
  $('#ai-save').onclick = saveAI;
  $('#ai-test').onclick = runDiag;
  $('#acc-new').onclick = () => newAccountPane(S.mgrTab !== '全部' ? S.mgrTab : '');
  $$('.set-item').forEach(b => b.onclick = () => showPane(b.dataset.pane));
  $('#set-back').onclick = () => S.setPane === 'dyn' ? showPane(S.dynBack) : showPane(null);
  $('#acc-edit').onclick = () => { const n = S.accView && S.accView.name; closeSheet('acc'); if (n) setTimeout(() => openSettings({ edit: n }), 200); };
  { let x0 = null; const d = $('#sh-acc');
    d.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    d.addEventListener('touchend', e => { if (x0 != null && e.changedTouches[0].clientX - x0 < -70) closeSheet('acc'); x0 = null; }, { passive: true }); }
  $('#tag-new').onclick = async () => { const t = await addTag(); if (t) { S.mgrTab = t; renderAccMgr(); } };
  $('#lnkAccAdd').onclick = () => openAccountEditor(S.accTab !== '全部' ? S.accTab : '');
  $('#ms-day').onchange = e => setMonthStart(e.target.value);
  $('#ms-shift').onchange = e => setMonthShift(e.target.checked);
  $('#p-recNoAI').onchange = async e => { S.prefs.recNoAI = e.target.checked; await persist('prefs'); toast(e.target.checked ? '✓ 對帳不用 AI' : '對帳時會使用 AI'); fillSetNav(); };
  $('#catMgrSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.catMgrType = b.dataset.ct; renderCatMgr(); };
  $('#nc-add').onclick = async () => { if (await addCategory(S.catMgrType || '支出', $('#nc-name').value, $('#nc-icon').dataset.v)) { $('#nc-name').value = ''; renderCatMgr(); } };
  $('#nc-pick').innerHTML = iconPicker('nc-icon'); bindPicker($('#nc-pick'));
  $('#p-queue').onchange = e => { S.prefs.queuePhotos = e.target.checked; persist('prefs'); };
  $('#o-sheet').onclick = () => S.meta.sheetUrl ? window.open(S.meta.sheetUrl, '_blank') : toast('請先連線');
  $('#o-sync').onclick = () => sync(true);
  $('#o-reset').onclick = async () => {
    if (!await askConfirm('會刪除這支手機上的所有資料（含未同步的紀錄），試算表上的資料不受影響。確定？')) return;
    DB.db.close(); indexedDB.deleteDatabase('kakeibo'); location.reload();
  };
  window.addEventListener('online', () => { renderSync(); sync(); });
  window.addEventListener('offline', renderSync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { renderPage(); sync(); } });
  let rT; window.addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { if (S.page === 'ana' || S.page === 'list') renderPage(); }, 200); });
  setInterval(() => { if (pendingCount()) sync(); }, 5 * 60 * 1000);
}

// ---------- 啟動 ----------
async function boot() {
  hydrate();
  if (!isTouch()) {
    $$('.scan-lbl').forEach(x => x.textContent = '上傳收據／截圖');
    const q = $('.quick [data-q=scan]'); if (q) q.lastChild.textContent = '上傳辨識';
    if (!isMac) $$('.drop-hint kbd').forEach((k, i) => { if (i === 0) k.textContent = 'Ctrl'; });
  }
  await DB.open();
  for (const k of ['conn', 'prefs', 'meta', 'rates', 'reports', 'lastSync', 'inv']) {
    const v = await DB.get('kv', k);
    if (v != null) S[k] = k === 'prefs' ? Object.assign(S.prefs, v) : v;
  }
  await reload();
  S.listMonth = S.anaMonth = cycleKey(today());
  bind();
  renderSync(); renderPage(); whatsNew(); renderRegion(); setTimeout(runLoans, 2500);
  if (!NATIVE && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (NATIVE) document.documentElement.classList.add('native');
  sync();
  if (!canOnline()) setTimeout(fillTwdAll, 1500);
  setTimeout(checkClipPill, 1200);
  window.addEventListener('focus', () => setTimeout(checkClipPill, 300));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(checkClipPill, 400); });
  const qs = new URLSearchParams(location.search);
  if (qs.has('new') || qs.has('scan')) { history.replaceState(null, '', location.pathname); openEntry(); if (qs.has('scan')) toast('按右上相機圖示拍收據'); }
}
boot();
