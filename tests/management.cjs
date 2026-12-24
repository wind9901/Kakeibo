const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const zlib=require('node:zlib'),crypto=require('node:crypto');
const SH=Object.fromEntries('TX ITEMS ACC CAT STORE TRIP INV INVLOG REPORT PRICE'.split(' ').map(k=>[k,k]));
const HEADERS=Object.fromEntries(Object.keys(SH).map(k=>[k,['id','date','value']]));
const props={API_TOKEN:'private', AI_API_KEY:'private', BUDGETS:'{"coffee":1}'};
const store={
  getProperties:()=>({...props}),getProperty:k=>props[k],
  setProperty:(k,v)=>{props[k]=v;},deleteProperty:k=>delete props[k]
};
class Sheet {
  constructor(name,rows) {this.name=name;this.rows=rows;}
  getName(){return this.name;}
  getLastRow(){return this.rows.length;}
  getLastColumn(){return Math.max(...this.rows.map(x=>x.length));}
  getMaxColumns(){return 100;}
  getMaxRows(){return 500;}
  getRange(r,c,h=1,w=1){
    const read=()=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>this.rows[r+i-1]?.[c+j-1]??''));
    const setValues=values=>{
      if (this.fail){this.fail=false;throw Error('failed');}
      assert.equal(values.length,h);
      values.forEach((row,i)=>{
        assert.equal(row.length,w);
        row.forEach((v,j)=>{(this.rows[r+i-1]??=[])[c+j-1]=v;});
      });
    };
    return {getValues:read,getValue:()=>read()[0][0],setValues,setValue:x=>setValues([[x]]),
      getFormulas:()=>read().map(x=>x.map(()=>'')),setNumberFormat(){return this;},clearContent:()=>setValues(read().map(x=>x.map(()=>'')))};
  }
  appendRow(row){this.rows.push(row);}
  deleteRow(n){this.rows.splice(n-1,1);}
  hideSheet(){}
}
const sheets=Object.fromEntries(Object.keys(SH).map(k=>[k,new Sheet(k,[HEADERS[k]])]));
const tx=sheets.TX.rows;
tx.push(['a','2026/1/2',100],['b','2026-02-30',200]);
sheets.ITEMS.appendRow(['orphan','2026-01-02',100]);
const ss={getId:()=> 'book', getUrl:()=> 'sheet',getSheetByName:k=>sheets[k],insertSheet:k=>sheets[k]=new Sheet(k,[])};
const archive=new Sheet('vault',[['ID','時間','原因','交易筆數','校驗','資料']]);
props.ARCHIVE_book='vault';
const blob=v=>({getBytes:()=>Buffer.from(v),getDataAsString:()=>Buffer.from(v).toString()});
const c=vm.createContext({
  Date,SH,HEADERS,TZ:'Asia/Tokyo',PropertiesService:{getScriptProperties:()=>store},
  SpreadsheetApp:{getActiveSpreadsheet:()=>ss,openById:()=>({getSheetByName:()=>archive}),flush(){}},
  ScriptApp:{getProjectTriggers:()=>[]},
  Utilities:{base64Encode:b=>Buffer.from(b).toString('base64'),base64Decode:s=>Buffer.from(s,'base64'),
    getUuid:crypto.randomUUID,newBlob:blob,gzip:b=>blob(zlib.gzipSync(b.getBytes())),ungzip:b=>blob(zlib.gunzipSync(b.getBytes())),
    computeDigest:(_,str)=>crypto.createHash('sha256').update(str).digest(),DigestAlgorithm:{},Charset:{}},
  fmtDate_:String,txExists_:()=>true
});
vm.runInContext(fs.readFileSync('backend/Management.gs','utf8'),c);
const call=(task,args={})=>c.mgManage_({task,book:'sheet',...args});
assert.throws(()=>call('save',{book:'other'}),/帳本已變更/);
const {id}=call('save');
assert(!JSON.stringify(call('download',{id})).includes('private'));
const scan=call('scan');
assert.equal(scan.invalid.length,1);
assert.equal(scan.orphans.length,1);
assert.equal(scan.dates.length,1);
assert.throws(()=>call('fix',{revision:'stale'}),/變更/);
call('fix',scan);
assert.equal(tx[1][1],'2026-01-02');
const rules=[{names:['a'],brand:'Coffee',category:'食品'}];
call('rules',{rules,previous:[]});
assert.throws(()=>call('rules',{rules,previous:[]}),/變動/);
const preview=call('preview',{id});
assert.equal(preview.changed,1);
tx[1][2]=101;
assert.throws(()=>call('restore',{id,...preview}),/變動/);
tx[1][2]=100;
sheets.TX.fail=true;
assert.throws(()=>call('restore',{id,...preview}),/已回復/);
assert.equal(tx[1][1],'2026-01-02');
call('restore',{id,...preview});
assert.equal(tx[1][1],'2026/1/2');
assert.equal(props.API_TOKEN,'private');
assert.equal(props.STORE_RULES,undefined);
assert.equal(call('list').entries.length,5);
archive.rows[1][4]='tampered';
assert.throws(()=>call('restore',{id,...preview}),/校驗/);
c.mgRemember_(['a','2026-12-01','支出',1,'JPY',1],[],'刪除');
const item=call('history').history[0];
assert.throws(()=>call('recover',{id:item.key}),/仍存在/);
console.log('Management PASS');
// Restore an archived edit only after a fresh preview, then restore a missing row once.
const old=['x','2026-12-01','支出',100,'JPY',100,1,'餐飲','現金'];
const live=[...old]; live[5]=200;
c.getAccounts_=()=>[{name:'現金'}];
c.readRows_=name=>name==='TX'?[live]:[];
let last;
c.writeLedgerRows_=(row,items)=>{last={row,items};};
c.mgRemember_(old,[['x','item']],'修改前');
const edit=call('history').history[0];
const review=call('inspectEdit',{id:edit.key});
assert.match(review.now,/200/);
assert.match(review.before,/100/);
assert.throws(()=>call('undoEdit',{id:edit.key,revision:'wrong'}),/變動/);
call('undoEdit',{id:edit.key,revision:review.revision});
assert.equal(last.row[5],100);
assert.equal(last.items.length,1);
c.txExists_=()=>false;
c.mgRemember_(old,[],'刪除');
const deleted=call('history').history[0];
call('recover',{id:deleted.key});
assert.equal(last.row[0],'x');
assert.equal(last.items.length,0);
console.log('Journal PASS');
