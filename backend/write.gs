// 原地更新，品項和交易列都保留舊值以便寫入失敗時復原。
// 呼叫端 push_ 已持有 ScriptLock。這是補償機制，無法涵蓋執行程序被強制中止。
function writeLedgerRows_(row, items) {
  const id = String(row[0]);
  const main = sheet_(SH.TX), detail = sheet_(SH.ITEMS);
  const matches = sh => {
    const count = sh.getLastRow() - 1;
    const found = [];
    if (count > 0) sh.getRange(2, 1, count, 1).getValues().forEach((r, i) => {
      if (String(r[0]) === id) found.push(i + 2);
    });
    return found;
  };
  const existing = matches(main), oldItems = matches(detail);
  if (existing.length > 1) throw new Error('交易 ID 重複，請先核對試算表');
  const literal = values => values.map(v => {
    if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('數字格式錯誤');
    if (v instanceof Date && !Number.isFinite(v.getTime())) throw new Error('建立時間錯誤');
    return typeof v === 'string' && v.startsWith('=') ? "'" + v : v;
  });
  const changes = [];
  function stage(sh, index, data) {
    if (data.some(r => r.length !== HEADERS[sh.getName()].length)) throw new Error('寫入欄數錯誤');
    const range = sh.getRange(index, 1, data.length, data[0].length);
    const before = range.getValues(), formulas = range.getFormulas();
    const backup = before.map((r, i) => literal(r).map((v, j) => formulas[i][j] || v));
    changes.push({range, backup, data: data.map(literal)});
  }
  const next = existing[0] || main.getLastRow() + 1;
  const extra = items.slice(oldItems.length);
  const start = detail.getLastRow() + 1;
  for (const [sh, end] of [[main, next], [detail, start + extra.length - 1]]) {
    const max = sh.getMaxRows();
    if (end > max) sh.insertRowsAfter(max, end - max);
  }
  oldItems.forEach((n, i) => stage(detail, n, [items[i] || Array(HEADERS[SH.ITEMS].length).fill('')]));
  if (extra.length) stage(detail, start, extra);
  stage(main, next, [row]);
  const applied = [];
  try {
    for (const change of changes) {
      applied.push(change);
      change.range.setValues(change.data);
    }
    SpreadsheetApp.flush();
  } catch (err) {
    let failed = false;
    for (const change of applied.reverse()) {
      try { change.range.setValues(change.backup); } catch (_) { failed = true; }
    }
    try { SpreadsheetApp.flush(); } catch (_) { failed = true; }
    if (failed) throw new Error('復原未完成，請核對交易與品項：' + id);
    throw err;
  }
}

function ledgerLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); }
  finally { lock.releaseLock(); }
}
