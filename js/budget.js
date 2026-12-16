// IKURAですか — 每月支出上限（每個大分類，日本區／台灣區分開設定，金額用該區的幣別）
'use strict';
const budgets = () => ((S.prefs.budgets || {})[REG()] || {});
function budgetRows(ym) {
  const b = budgets(), by = monthStats(ym).byCat || {};
  return Object.keys(b).filter(k => b[k] > 0).map(k => ({ cat: k, limit: b[k], spent: by[k] || 0 }))
    .map(r => ({ ...r, pct: r.spent / r.limit })).sort((a, b) => b.pct - a.pct);
}
/** 存檔前先記下各期的分類花費，存完後比較是否剛超過 80% / 100% */
function budgetSnap(txs) {
  const b = budgets(), snap = {};
  (txs || []).forEach(t => { if (t.type !== '支出' || !(b[t.category] > 0)) return; const ym = cycleKey(t.date); snap[ym] = snap[ym] || { ...(monthStats(ym).byCat || {}) }; });
  return snap;
}
function budgetAlert(snap) {
  const b = budgets(), msgs = [];
  Object.keys(snap || {}).forEach(ym => {
    const now = monthStats(ym).byCat || {}, was = snap[ym];
    Object.keys(b).forEach(k => {
      if (!(b[k] > 0)) return;
      const p0 = (was[k] || 0) / b[k], p1 = (now[k] || 0) / b[k];
      if (p1 >= 1 && p0 < 1) msgs.push(`「${k}」本期已超過上限 ${rm(b[k])}（已花 ${rm(now[k])}）`);
      else if (p1 >= 0.8 && p0 < 0.8) msgs.push(`「${k}」本期已用了上限的 ${Math.round(p1 * 100)}%，還剩 ${rm(b[k] - now[k])}`);
    });
  });
  return msgs;
}
function showBudgetAlert(snap) {
  const m = budgetAlert(snap);
  if (m.length) setTimeout(() => toastAct('⚠ ' + m.join('\n'), '查看', () => { go('home'); setTimeout(() => { const c = $('#h-bud'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 200); }, 7000), 1800);
}
/** 首頁卡片 */
function renderBudgetCard(ym) {
  const box = $('#h-bud'); if (!box) return;
  const rows = budgetRows(ym);
  box.classList.toggle('hidden', !rows.length);
  if (!rows.length) return;
  const r = cycleRange(ym), t = today();
  const left = t >= r.from && t <= r.to ? Math.round((new Date(r.to + 'T12:00:00') - new Date(t + 'T12:00:00')) / 864e5) + 1 : 0;
  box.innerHTML = `<h3>本期支出上限 <button class="link" id="h-budSet">設定</button></h3>` + rows.map(x => {
    const st = x.pct >= 1 ? 'over' : x.pct >= 0.8 ? 'warn' : '';
    const rest = x.limit - x.spent;
    return `<div class="bud drill ${st}" data-dc="${esc(x.cat)}"><div class="bud-h"><span class="nm">${esc(x.cat)}</span><span class="num v">${rm(x.spent)}<small> / ${rm(x.limit)}</small></span></div>
      <div class="track"><div class="fill" style="width:${Math.min(100, x.pct * 100)}%"></div></div>
      <div class="bud-s">${rest >= 0 ? `還剩 ${rm(rest)}${left ? `・每天約 ${rm(rest / left)}` : ''}` : `超過 ${rm(-rest)}`}</div></div>`;
  }).join('');
  $$('#h-bud [data-dc]').forEach(x => x.onclick = () => openDrill({ ym, cat: x.dataset.dc }));
  $('#h-budSet').onclick = e => { e.stopPropagation(); openSettings('budget'); };
}
/** 近 12 個完整區間（不含本期）每個分類每月花費的中位數；沒花的月份算 0 */
function budgetMedians() {
  const k = cycleKey(today()), ms = [];
  for (let i = 1; i <= 12; i++) ms.push(monthStats(addMonths(k, -i)).byCat || {});
  const cats = new Set(); ms.forEach(m => Object.keys(m).forEach(c => cats.add(c)));
  const out = {};
  cats.forEach(c => {
    const v = ms.map(m => m[c] || 0).sort((a, b) => a - b);
    const med = (v[5] + v[6]) / 2;
    if (med > 0) out[c] = med;
  });
  return out;
}
const niceUp = (v, tw) => { const st = tw ? (v >= 5000 ? 500 : 100) : (v >= 50000 ? 5000 : v >= 10000 ? 1000 : 500); return Math.ceil(v / st) * st; };
async function autoBudget() {
  const med = budgetMedians(), tw = REG() === 'tw';
  const list = Object.keys(med).filter(c => c !== 'ふるさと納税').sort((a, b) => med[b] - med[a]);
  if (!list.length) return toast('過去 12 個月還沒有足夠的支出紀錄');
  const val = Object.fromEntries(list.map(c => [c, niceUp(med[c], tw)]));
  const had = Object.keys(budgets()).length;
  if (!await askConfirm(`依過去 12 個月的中位數設定 ${list.length} 個分類的上限：\n\n${list.map(c => `${c}　${rm(val[c])}`).join('\n')}\n\n${had ? '已設定的上限會被取代；' : ''}中位數是 0 的分類（多數月份沒花）不設上限。`, { ok: '套用' })) return;
  S.prefs.budgets = S.prefs.budgets || {};
  S.prefs.budgets[REG()] = val;
  await persist('prefs');
  await DB.put('ops', { op: 'settings', settings: { budgets: S.prefs.budgets } });
  toast(`✓ 已自動設定 ${list.length} 個分類的上限`);
  renderBudgetPane(); fillSetNav(); renderPage(); sync();
}
/** 設定頁 */
function renderBudgetPane() {
  const box = $('#bud-list'); if (!box) return;
  const b = budgets(), ym = cycleKey(today()), by = monthStats(ym).byCat || {}, med = budgetMedians();
  const names = cats('支出').map(c => c.name);
  const list = [...new Set([...names, ...Object.keys(by)])].filter(k => k !== 'ふるさと納税' || REG() === 'jp');
  $('#bud-reg').textContent = REG() === 'tw' ? '台灣區（台幣）' : '日本區（日圓）';
  box.innerHTML = list.map(k => `<div class="frow"><div class="grow">${esc(k)}<small>本期已花 ${rm(by[k] || 0)}${med[k] ? `・中位數 ${rm(med[k])}` : ''}</small></div><input class="num" inputmode="numeric" data-bud="${esc(k)}" value="${b[k] > 0 ? b[k] : ''}" placeholder="不限" style="flex:none;width:110px;text-align:right"></div>`).join('');
  $$('#bud-list [data-bud]').forEach(i => i.onchange = () => saveBudget(i.dataset.bud, i.value));
  $('#bud-auto').onclick = autoBudget;
  $('#bud-clear').classList.toggle('hidden', !Object.keys(b).length);
  $('#bud-clear').onclick = async () => { if (!await askConfirm('清除這一區所有分類的上限？')) return; S.prefs.budgets[REG()] = {}; await persist('prefs'); await DB.put('ops', { op: 'settings', settings: { budgets: S.prefs.budgets } }); toast('已清除所有上限'); renderBudgetPane(); fillSetNav(); renderPage(); sync(); };
}
async function saveBudget(cat, v) {
  const n = parseAmt(v);
  if (String(v).trim() && !(n >= 0)) return toast('請輸入金額');
  S.prefs.budgets = S.prefs.budgets || {};
  const reg = S.prefs.budgets[REG()] = { ...(S.prefs.budgets[REG()] || {}) };
  if (n > 0) reg[cat] = Math.round(n); else delete reg[cat];
  await persist('prefs');
  await DB.put('ops', { op: 'settings', settings: { budgets: S.prefs.budgets } });
  toast(n > 0 ? `✓ 「${cat}」每月上限 ${rm(n)}` : `已取消「${cat}」的上限`);
  fillSetNav(); renderPage(); sync();
}
