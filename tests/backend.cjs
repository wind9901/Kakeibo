const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const helper = fs.readFileSync('backend/write.gs','utf8');
const data = {tx:[['A',1],['B',9]],items:[['A','old'],['B','other'],['A','old2']]};
let fail = false;
function sheet_(name) {
  const rows = data[name];
  return {
    getName:()=>name, getMaxRows:()=>100, getLastRow:()=>rows.length+1,
    getRange(n,col,h,w) {
      const read = () => Array.from({length:h},(_,i)=> (rows[n-2+i] || ['','']).slice(0,w));
      return {getValues:read, getFormulas:()=>read().map(r=>r.map(()=>'')),
        setValues(values) {
          if (fail && name==='tx') { fail=false; throw Error('simulated failure'); }
          values.forEach((r,i)=>rows[n-2+i]=Array.from(r));
        }};
    }
  };
}
const write = vm.runInNewContext(helper+';writeLedgerRows_', {
  SH:{TX:'tx',ITEMS:'items'},HEADERS:{tx:['',''],items:['','']},
  sheet_, SpreadsheetApp:{flush(){}}
});
const before = structuredClone(data);
fail=true;
assert.throws(()=>write(['A',2],[['A','new']]),/simulated/);
assert.deepEqual(data,before);
assert.throws(()=>write(['A',Infinity],[]));
assert.deepEqual(data,before);
write(['A',2],[['A','=text']]);
assert.deepEqual(data.items,[['A',"'=text"],['B','other'],['','']]);
assert.deepEqual(data.tx,[['A',2],['B',9]]);
write(['C',4],[['C','new']]);
assert.deepEqual(data.tx[2],['C',4]);
assert.deepEqual(data.items[3],['C','new']);
const upgrade = require('../backend/upgrade.js');
assert.throws(()=>upgrade('wrong version',helper),/版本不符/);
console.log('PASS');
// Exercise the actual edit path with the pasted v4.17 section boundaries.
const sample = `function addTx_(tx, replace) {
  if (replace) deleteTx_(tx.id);
  else if (txExists_(tx.id)) return {ok:true,dup:true};
  const original=tx.original, rate=1, type=tx.type, date='2026-01-01';
  if (!(original > 0)) throw Error('金額');
  sheet_(SH.TX).appendRow([tx.id, '是']);

  const items = (tx.items || []).filter(it => it.name || it.name_zh);
  if (items.length && type === '支出') {
    const rows = items.map(it => [tx.id, it.name]);
    const sh = sheet_(SH.ITEMS);
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  }
  if (tx.store && type !== '振替') upsertStore_(tx, date);
  return {ok:true};
}
function other(req,t,e,e2,raw) {
  const fn = API[req.action];
  console.log('連線碼（貼到 App 設定）：' + t);
  console.log('連線碼：' + t);
  logError_('收據 JSON 解析', e.message, raw);
  logError_('收據 JSON 解析(重試)', e2.message, raw);
  if (rows.some(r => String(r[0]) === to)) throw new Error('已有同名帳戶：' + to);
  const i = rows.findIndex(r => String(r[0]) === from);
  if (i < 0) return; // 已經改過
  const itemAgg = {};
  if (d < from || d > to || tripIds[String(r[0])]) return;
  const api = {pull: () => pull_(),};
  c.get('setup_v411');
  ensureSetup_();
  c.put('setup_v411', '1', 21600);
  sh.clear();
}
function saveSettings_(s) {}`;
module.exports = sample;
const result = upgrade(sample, helper);
const calls = [];
const ctx = vm.createContext({Utilities:{newBlob:s=>({getBytes:()=>Buffer.from(s)})}});
vm.runInContext(result,ctx);
ctx.writeLedgerRows_ = (...args)=>calls.push(args);
assert.throws(()=>ctx.addTx_({id:'A',original:0},true),/金額/);
assert.equal(calls.length,0);
assert.equal(ctx.addTx_({id:'A',original:5,type:'支出',items:[{name:'茶'}]},true).ok,true);
assert.equal(calls[0][1][0][1],'茶');
assert.throws(()=>ctx.saveSettings_({loans:{value:'貸'.repeat(3000)}}),/設定過大/);
assert.throws(()=>upgrade(result,helper));
console.log('Upgrade PASS');
for (const gap of ['\n', '\n  \n\t', ' // 品項\r\n  ', '\n  /* 品項 */\n  ']) {
  const variant = sample.replace("'是']);\n\n  const items", "'是']);"+gap+"const items");
  const fixed = upgrade(variant, helper);
  new vm.Script(fixed);
  assert.ok(fixed.includes("const mainRow = [tx.id, '是'];"));
  assert.equal(fixed.match(/let itemRows = \[\]/g).length,1);
}
assert.throws(()=>upgrade(sample.replace('const items = (tx.items','const items = (other.items'),helper),/無法定位/);
assert.throws(()=>upgrade(sample.replace("[tx.id, '是']","[tx.id, '']"),helper),/確認欄/);
