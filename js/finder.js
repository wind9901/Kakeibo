// IKURAですか — 找功能：所有功能的入口清單（搜尋明細時一起找功能、設定頁最上面的「快速前往」）
'use strict';
const FEATURES = [
  ['記帳', '手動記帳', 'pencil', '記帳 新增 手入力 輸入 記一筆', () => openEntry()],
  ['記帳', 'AI 辨識收據・截圖', 'camera', '收據 拍照 截圖 AI 辨識 レシート 發票 掃描', () => aiMenu()],
  ['記帳', '轉帳・提款・繳卡費', 'transfer', '轉帳 振替 提款 存款 繳卡費 儲值 換匯', () => openEntry({ type: '振替' })],
  ['記帳', '待確認（辨識完還沒存）', 'clock', '待確認 暫存 稍後 草稿 未確認', () => { if (!S.drafts.length) return toast('目前沒有待確認的項目'); S.multi = { ids: S.drafts.map(d => d.id), errs: [], pending: true }; openMulti(); }],
  ['對帳', '對帳・匯入明細', 'doc', '對帳 匯入 明細 比對 信用卡 銀行 CSV PDF 帳單 statement 照合 重複 漏記 AI對帳', () => startReconcile()],
  ['對帳', '校正帳戶餘額', 'okCircle', '校正 餘額 調整 對不上 差額', () => { go('home'); toast('點帳戶卡片 → 校正餘額'); }],
  ['分析', '日常開銷分析', 'chart', '分析 圖表 分類 趨勢 支出 統計', () => { S.anaMode = 'daily'; go('ana'); }],
  ['分析', '出差（報銷）', 'briefcase', '出差 出張 報銷 精算', () => { S.anaMode = 'trip'; go('ana'); }],
  ['分析', 'ふるさと納税', 'heart', 'ふるさと 納税 寄附 寄付 返禮品 ワンストップ', () => { setRegion('jp'); S.anaMode = 'furu'; ensureFuruCat(); go('ana'); }],
  ['分析', 'AI 週報・月報', 'sparkles', '報告 週報 月報 レポート 建議 省錢', () => go('rep')],
  ['資產', '股票・RSU・ESPP', 'trend', '股票 資產 台股 美股 RSU ESPP 持股 賣出 股價', () => go('inv')],
  ['資產', '台灣房貸・貸款', 'home', '房貸 貸款 ローン 還款 本金 利息 寬限期', () => { setRegion('tw'); go('home'); setTimeout(() => { const c = document.querySelector('.loan-card'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 200); }],
  ['資產', '汽車（加油、油耗）', 'car', '汽車 車 加油 油耗 過路費 停車 ETC', () => go('car')],
  ['設定', '帳戶管理', 'bank', '帳戶 口座 新增帳戶 信用卡 銀行 卡號 末四碼 結帳日', () => openSettings('acc')],
  ['設定', '記帳分類', 'tag', '分類 カテゴリ 子分類', () => openSettings('cat')],
  ['設定', '股票帳戶（券商）', 'trend', '券商 股票帳戶 永豐 Fidelity', () => openSettings('brokers')],
  ['設定', 'AI 與地圖 Key', 'sparkles', 'AI Key Gemini Claude 模型 地圖 Places API 金鑰', () => openSettings('ai')],
  ['設定', '外觀・配色・頁面順序', 'palette', '外觀 配色 主題 深色 淺色 玻璃 dock 順序', () => openSettings('look')],
  ['設定', '每月支出上限', 'target', '預算 上限 支出上限 提醒 超支 予算 budget', () => openSettings('budget')],
  ['設定', '記帳區間（每月起始日）', 'calendar', '區間 起始日 發薪日 月初 假日 提前 平日', () => openSettings('period')],
  ['設定', '連線與同步', 'cloud', '同步 連線 試算表 網址 連線碼', () => openSettings('conn')],
  ['設定', '版本更新紀錄', 'history', '版本 更新 紀錄 新功能', () => openSettings('log')],
];
const normF = s => String(s || '').toLowerCase().normalize('NFKC').replace(/\s+/g, '');
function findFeatures(q) {
  const k = normF(q); if (!k) return [];
  return FEATURES.map((f, i) => {
    const name = normF(f[1]), kw = normF(f[3]);
    const sc = name.includes(k) ? 3 : f[3].split(/\s+/).some(w => normF(w) === k) ? 2.5 : kw.includes(k) ? 2 : 0;
    return [sc, i];
  }).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 5).map(x => x[1]);
}
function featureBtn(i) {
  const f = FEATURES[i];
  return `<button class="feat" data-feat="${i}"><span class="fi">${icon(f[2])}</span><span class="fl"><b>${esc(f[1])}</b><small>${esc(f[0])}</small></span><span class="chev">›</span></button>`;
}
function runFeature(i) {
  const f = FEATURES[i]; if (!f) return;
  closeSheet('set'); closeSheet('detail'); closeSheet('acc');
  setTimeout(f[4], 120);
}
function bindFeatures(root) { $$('[data-feat]', root).forEach(b => b.onclick = () => runFeature(Number(b.dataset.feat))); }
/** 設定頁最上面：找功能＋快速前往 */
function renderSetFinder() {
  const box = $('#set-find'); if (!box) return;
  const quick = ['對帳・匯入明細', '待確認（辨識完還沒存）', '台灣房貸・貸款', 'ふるさと納税', '出差（報銷）', 'AI 週報・月報'].map(n => FEATURES.findIndex(f => f[1] === n)).filter(i => i >= 0);
  box.innerHTML = `<div class="set-q"><span>${icon('search')}</span><input id="set-q" type="search" placeholder="找功能或設定，例如：對帳、房貸、Key" autocomplete="off"></div>
    <div id="set-qr"></div>
    <div class="set-quick" id="set-quick"><div class="set-qh">快速前往</div><div class="feat-grid">${quick.map(i => `<button class="featc" data-feat="${i}">${icon(FEATURES[i][2])}<span>${esc(FEATURES[i][1].replace(/（.*）/, ''))}</span></button>`).join('')}</div></div>`;
  const inp = $('#set-q');
  inp.oninput = () => {
    const ids = findFeatures(inp.value);
    $('#set-qr').innerHTML = inp.value.trim() ? (ids.length ? `<div class="feat-list">${ids.map(featureBtn).join('')}</div>` : `<div class="hint" style="margin:8px 4px">找不到「${esc(inp.value.trim())}」。也可以到明細頁搜尋紀錄。</div>`) : '';
    $('#set-quick').classList.toggle('hidden', !!inp.value.trim());
    bindFeatures($('#set-qr'));
  };
  bindFeatures(box);
}
