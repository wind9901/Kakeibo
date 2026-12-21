function upgrade(source, helper) {
  let s = source.replace(/\r\n/g, '\n');
  function change(a, b) {
    if (s.split(a).length !== 2) throw Error('版本不符或已更新，請確認原始碼包含唯一的 ' + a.slice(0, 55));
    s = s.replace(a, () => b);
  }
  change('if (replace) deleteTx_(tx.id);\n  else if (txExists_(tx.id))', 'if (!replace && txExists_(tx.id))');
  change('if (!(original > 0))', 'if (!Number.isFinite(original) || !(original > 0))');
  change('sheet_(SH.TX).appendRow([tx.id,', 'const mainRow = [tx.id,');
  // 只處理 addTx_ 內的主列與品項交界，容許縮排、空行與行尾註解。
  const start = s.indexOf('const mainRow = [tx.id,');
  const end = s.indexOf('\nfunction ', start);
  const body = s.slice(start, end < 0 ? s.length : end);
  const boundary = /\]\s*\)\s*;((?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*)(?=const\s+items\s*=\s*\(\s*tx\.items\b)/g;
  const matches = [...body.matchAll(boundary)];
  if (matches.length !== 1) throw Error('版本不符或已更新，無法定位交易列與品項');
  const match = matches[0];
  if (!/['"]是['"]\s*,?\s*$/.test(body.slice(0, match.index))) {
    throw Error('版本不符或已更新，請核對交易列末尾的確認欄');
  }
  const offset = start + match.index;
  s = s.slice(0, offset) + '];' + match[1] + 'let itemRows = [];\n  ' + s.slice(offset + match[0].length);
  change('const rows = items.map(it => [tx.id,', 'itemRows = items.map(it => [tx.id,');
  change(`    const sh = sheet_(SH.ITEMS);
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  }
  if (tx.store && type !== '振替') upsertStore_(tx, date);`, `  }
  if (!(rate > 0 && Number.isFinite(rate))) throw new Error('無效匯率');
  writeLedgerRows_(mainRow, itemRows);
  if (tx.store && type !== '振替') {
    try { upsertStore_(tx, date); } catch (e) { logError_('店家更新', '交易已儲存，店家統計更新失敗', ''); }
  }`);
  change('const fn = API[req.action];', 'const fn = typeof req.action === "string" && Object.prototype.hasOwnProperty.call(API, req.action) && API[req.action];');
  change("console.log('連線碼（貼到 App 設定）：' + t);", '');
  change("console.log('連線碼：' + t);", '');
  change("logError_('收據 JSON 解析', e.message, raw)", "logError_('收據 JSON 解析', '格式錯誤', '')");
  change("logError_('收據 JSON 解析(重試)', e2.message, raw)", "logError_('收據 JSON 解析(重試)', '格式錯誤', '')");
  change("if (rows.some(r => String(r[0]) === to)) throw new Error('已有同名帳戶：' + to);\n  const i = rows.findIndex(r => String(r[0]) === from);\n  if (i < 0) return; // 已經改過", `const i = rows.findIndex(r => String(r[0]) === from);
  const exists = rows.some(r => String(r[0]) === to);
  if (i < 0 && exists) return replaceAccountInTx_(from, to);
  if (i < 0) throw new Error('原帳戶不存在');
  if (exists) throw new Error('已有同名帳戶：' + to);`);
  change('const itemAgg = {};', "const eligible = new Set(txs.filter(t => t.type === '支出').map(t => t.id));\n  const itemAgg = Object.create(null);");
  change('if (d < from || d > to || tripIds[String(r[0])])', 'if (!eligible.has(String(r[0])) || d < from || d > to || tripIds[String(r[0])])');
  change('function saveSettings_(s) {', `function saveSettings_(s) {
  for (const key of ['cardBills','accRegion','loans','budgets','furusato','brokers','accOrder']) {
    if (!(key in s)) continue;
    const value = s[key];
    if (!value || typeof value !== 'object') throw new Error(key + ' 設定格式錯誤');
    if (key === 'brokers' && (!Array.isArray(value) || value.length > 50)) throw new Error('券商最多 50 筆');
    if (key === 'accOrder' && (!Array.isArray(value) || value.length > 200)) throw new Error('帳戶排序最多 200 筆');
    const json = JSON.stringify(key === 'accOrder' ? value.map(String) : value);
    if (Utilities.newBlob(json).getBytes().length > 8000) throw new Error(key + ' 設定過大，已保留原設定');
  }`);
  change('pull: () => pull_(),', 'pull: () => ledgerLock_(() => pull_()),');
  change("  ensureSetup_();\n  c.put('setup_v411', '1', 21600);", `  ledgerLock_(() => {
    if (c.get('setup_v418_safe')) return;
    ensureSetup_();
    SpreadsheetApp.flush();
    c.put('setup_v418_safe', '1', 21600);
  });`);
  change("c.get('setup_v411')" , "c.get('setup_v418_safe')");

  change('  sh.clear();', `  if (lastRow > 1) {
    const unknown = old.some(h => !headers.includes(HEADER_ALIASES[h] || h));
    if (unknown || Object.keys(idx).length !== old.length) throw new Error(name + ' 有自訂或重複欄位，已停止升級');
    sh.copyTo(sh.getParent());
  }
  sh.clear();`);
  return s + '\n' + helper;
}
if (typeof module !== 'undefined') module.exports = upgrade;
