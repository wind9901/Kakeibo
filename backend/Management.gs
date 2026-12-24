// Kakeibo management v1. No API credentials or triggers in snapshots.
const MG_KEYS = ['ACCOUNT_TYPES_CUSTOM','ACC_ORDER','DEFAULT_PAY','CARD_BILLS','BROKERS','ACC_REGION','LOANS','FURUSATO','BUDGETS','MONTH_START','MONTH_SHIFT','STORE_RULES'];
const MG_ARCHIVE = 'IKURA_ARCHIVE_1';
const MG_JOURNAL = 'IKURA_異動';
function mgProps_() { return PropertiesService.getScriptProperties(); }
function mgPack_(data) {
  return Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(data),'application/json','data.json')).getBytes());
}
function mgUnpack_(str) {
  return JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(str),'application/gzip','data.gz')).getDataAsString('UTF-8'));
}
function mgDigest_(data) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(data),Utilities.Charset.UTF_8));
}
function mgRules_() { return JSON.parse(mgProps_().getProperty('STORE_RULES') || '[]'); }
function mgBook_(ss) {
  const sheets = {};
  for (const name of [SH.TX,SH.ITEMS,SH.ACC,SH.CAT,SH.STORE,SH.TRIP,SH.INV,SH.INVLOG,SH.REPORT,SH.PRICE]) {
    const sh = ss.getSheetByName(name), headers = HEADERS[name];
    if (!sh || sh.getLastColumn() !== headers.length ||
        sh.getRange(1,1,1,headers.length).getValues()[0].join('|') !== headers.join('|')) {
      throw Error('請先核對欄位：'+name);
    }
    const count = sh.getLastRow()-1;
    if (!count) { sheets[name]=[]; continue; }
    const range = sh.getRange(2,1,count,headers.length);
    const formulas = range.getFormulas();
    sheets[name] = range.getValues().map((row,i)=>row.map((value,j)=>{
      if (formulas[i][j]) return {formula:formulas[i][j]};
      return value instanceof Date ? {ms:value.getTime()} : value;
    }));
  }
  const props = mgProps_().getProperties(), settings = {};
  for (const k of MG_KEYS) if (k in props) settings[k] = props[k];
  return {schema:1,book:ss.getId(),sheets,settings};
}
function mgVault_(ss,create) {
  const props=mgProps_(), key='ARCHIVE_'+ss.getId(), id=props.getProperty(key);
  if (!id && !create) return null;
  if (!id) {
    const file=SpreadsheetApp.create('IKURA 帳本備份 · '+ss.getName());
    const sheet=file.getSheets()[0];
    sheet.setName(MG_ARCHIVE);
    sheet.appendRow(['ID','時間','原因','交易筆數','校驗','資料']);
    props.setProperty(key,file.getId());
    return sheet;
  }
  const sheet=SpreadsheetApp.openById(id).getSheetByName(MG_ARCHIVE);
  if (!sheet || sheet.getRange(1,1).getValue()!=='ID') throw Error('備份檔格式錯誤，請檢查 Google Drive');
  return sheet;
}
function mgList_(sheet) {
  if (!sheet || sheet.getLastRow()<2) return [];
  return sheet.getRange(2,1,sheet.getLastRow()-1,5).getValues().map(([id,time,reason,count,hash],i)=>
    ({id,time,reason,count,hash,row:i+2})).reverse();
}
function mgLoad_(ss,sheet,info) {
  if (!info) throw Error('找不到備份');
  const encoded=sheet.getRange(info.row,6,1,sheet.getLastColumn()-5).getValues()[0].join('');
  const data=mgUnpack_(encoded);
  if (data.schema!==1 || data.book!==ss.getId() || mgDigest_(data)!==info.hash) throw Error('備份校驗失敗');
  return data;
}
function mgSave_(ss,data,reason) {
  const sheet=mgVault_(ss,true), id=Utilities.getUuid(), time=Date.now();
  const cells=[id,time,reason,data.sheets[SH.TX].filter(r=>r[0]).length,mgDigest_(data),...mgPack_(data).match(/.{1,40000}/g)];
  if (cells.length>sheet.getMaxColumns()) sheet.insertColumnsAfter(sheet.getMaxColumns(),cells.length-sheet.getMaxColumns());
  const row=sheet.getLastRow()+1;
  if (row>sheet.getMaxRows()) sheet.insertRowsAfter(row-1,100);
  const range=sheet.getRange(row,1,1,cells.length);
  sheet.getRange(row,6,1,cells.length-5).setNumberFormat('@');
  range.setValues([cells]);
  SpreadsheetApp.flush();
  const entries=mgList_(sheet);
  mgLoad_(ss,sheet,entries.find(x=>x.id===id));
  // Keep manual copies indefinitely. Preserve weekly and monthly checkpoints.
  const weeks=new Set(),months=new Set();
  for (const item of entries) {
    if (!['每日','修正日期前','還原前','合併店家前','復原交易前'].includes(item.reason)) continue;
    const age=(time-item.time)/86400000;
    if (item.reason==='每日') {
      const month=Utilities.formatDate(new Date(item.time),TZ,'yyyy-MM');
      const week=Math.floor(item.time/604800000);
      const retain=(age<84 && !weeks.has(week)) || (age<366 && !months.has(month));
      weeks.add(week); months.add(month);
      if (retain) continue;
    }
    if (age>=30) sheet.deleteRow(item.row);
  }
  return id;
}
function ikuraDailyBackup() {
  ledgerLock_(()=>{
    const ss=SpreadsheetApp.openById(mgProps_().getProperty('IKURA_DAILY_BOOK'));
    mgSave_(ss,mgBook_(ss),'每日');
  });
}
function mgTimers_() { return ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='ikuraDailyBackup'); }
function mgSchedule_(ss,enabled) {
  const timers=mgTimers_();
  if (enabled) {
    mgVault_(ss,true);
    mgProps_().setProperty('IKURA_DAILY_BOOK',ss.getId());
    if (!timers.length) ScriptApp.newTrigger('ikuraDailyBackup').timeBased().everyDays(1).atHour(3).create();
  } else {
    timers.forEach(t=>ScriptApp.deleteTrigger(t));
    mgProps_().deleteProperty('IKURA_DAILY_BOOK');
  }
}
function mgRows_(rows,sh) {
  const width=HEADERS[sh.getName()].length, n=rows.length;
  if (rows.some(r=>r.length!==width)) throw Error('備份欄位不符');
  const old=sh.getLastRow()-1;
  if (n+1>sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(),n+1-sh.getMaxRows());
  if (n) sh.getRange(2,1,n,width).setValues(rows.map(row=>row.map(v=>{
    if (typeof v==='string' && /^[=']/.test(v)) return "'"+v;
    if (v && typeof v==='object') return v.formula || new Date(v.ms);
    return v;
  })));
  if (old>n) sh.getRange(n+2,1,old-n,width).clearContent();
}
function mgApply_(ss,data,names) {
  for (const name of names) mgRows_(data.sheets[name],ss.getSheetByName(name));
  const props=mgProps_();
  for (const key of MG_KEYS) {
    if (key in data.settings) props.setProperty(key,data.settings[key]);
    else props.deleteProperty(key);
  }
  SpreadsheetApp.flush();
}
function mgRestore_(ss,current,target) {
  const names=Object.keys(current.sheets).filter(k=>mgDigest_(current.sheets[k])!==mgDigest_(target.sheets[k]));
  for (const k of names) if (!Array.isArray(target.sheets[k]) || target.sheets[k].some(r=>r.length!==HEADERS[k].length)) throw Error('備份與目前欄位不一致');
  mgSave_(ss,current,'還原前');
  try { mgApply_(ss,target,names); }
  catch(e) {
    try { mgApply_(ss,current,names); } catch (_) { throw Error('復原未完成，請停止同步並檢查還原前備份'); }
    throw Error('還原失敗，已回復原資料');
  }
}
// Journal stores transaction and items together. It is deliberately outside restored tables.
function mgJournal_(create) {
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  let sh=ss.getSheetByName(MG_JOURNAL);
  if (!sh && create) {
    sh=ss.insertSheet(MG_JOURNAL);
    sh.appendRow(['版本','時間','交易','動作','日期','類型','金額','幣別','內容']);
    sh.hideSheet();
  }
  if (sh && sh.getRange(1,1).getValue()!=='版本') throw Error('異動工作表名稱衝突');
  return sh;
}
function mgRemember_(row,items,action) {
  const sh=mgJournal_(true), data=mgPack_({row,items});
  if (data.length>49000) throw Error('品項過多，請先分拆交易');
  const text=x=>'v:'+String(x);
  sh.appendRow([Utilities.getUuid(),Date.now(),text(row[0]),action,text(fmtDate_(row[1])),text(row[2]),Number(row[5]),text(row[4]),data]);
  const n=sh.getLastRow()-1;
  if (n>1) {
    const times=sh.getRange(2,2,n,1).getValues();
    let remove=0;
    while (remove<n && Number(times[remove][0])<Date.now()-30*86400000) remove++;
    if (remove) sh.deleteRows(2,remove);
  }
}
function mgHistory_() {
  const sh=mgJournal_(false);
  if (!sh || sh.getLastRow()<2) return [];
  return sh.getRange(2,1,sh.getLastRow()-1,8).getValues().map(([key,time,id,action,date,type,amount,currency],i)=>
    ({key,time,id:String(id).slice(2),action,date:String(date).slice(2),type:String(type).slice(2),amount,currency:String(currency).slice(2),index:i+2})).filter(x=>x.time>Date.now()-30*86400000).reverse();
}
function mgDate_(value) {
  const m=String(value).trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (!m) return '';
  const iso=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
  const d=new Date(iso+'T00:00:00Z');
  return Number.isFinite(+d) && d.toISOString().slice(0,10)===iso ? iso : '';
}
function mgScan_(data) {
  const ids=new Set(), dates=[], invalid=[], repeated=[], orphans=[];
  for (const name of [SH.TX,SH.ITEMS]) data.sheets[name].forEach((r,i)=>{
    if (!r[0]) return;
    const id=String(r[0]);
    if (name===SH.TX) { if (ids.has(id)) repeated.push(i+2); ids.add(id); }
    else if (!ids.has(id)) orphans.push(i+2);
    if (typeof r[1]==='object') return;
    const date=mgDate_(r[1]);
    if (!date) invalid.push(name+' #'+(i+2));
    else if (date!==r[1]) dates.push({name,row:i+2,from:r[1],date});
  });
  return {dates,invalid,repeated,orphans};
}
function mgManage_(req) {
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  if (req.book!==ss.getUrl()) throw Error('帳本已變更，請重新同步');
  const op=req.task;
  if (op==='history') return {history:mgHistory_()};
  if (op==='schedule') mgSchedule_(ss,req.enabled===true);
  if (op==='list' || op==='schedule') {
    const vault=mgVault_(ss,false);
    return {entries:mgList_(vault),daily:!!mgTimers_().length};
  }
  const current=mgBook_(ss), revision=mgDigest_(current);
  if (op==='save') return {id:mgSave_(ss,current,'手動')};
  if (op==='scan') return {revision,...mgScan_(current)};
  if (op==='rules') {
    const rules=req.rules;
    if (JSON.stringify(mgRules_())!==JSON.stringify(req.previous)) throw Error('規則已變動，請重新同步');
    if (!Array.isArray(rules) || rules.some(r=>!r || typeof r.brand!=='string' || !r.brand.trim() ||
      typeof r.category!=='string' || !Array.isArray(r.names) || !r.names.length ||
      r.names.some(n=>typeof n!=='string' || !n.trim()))) throw Error('店家規則格式錯誤');
    const used=new Map();
    for (const r of rules) for (const name of r.names) {
      const k=name.normalize('NFKC').toLowerCase().replace(/[\s・.\-－_]/g,'');
      if (!k || (used.has(k) && used.get(k)!==r)) throw Error('店家別名重複或無效');
      used.set(k,r);
    }
    const json=JSON.stringify(rules);
    if (Utilities.newBlob(json).getBytes().length>8000) throw Error('規則已達容量上限，請減少別名');
    mgSave_(ss,current,'合併店家前');
    mgProps_().setProperty('STORE_RULES',json);
    return {rules};
  }
  if (op==='fix') {
    if (revision!==req.revision) throw Error('帳本有變更，請重新檢查');
    const changes=mgScan_(current).dates;
    if (changes.length) {
      mgSave_(ss,current,'修正日期前');
      for (const c of changes) ss.getSheetByName(c.name).getRange(c.row,2).setNumberFormat('@').setValue(c.date);
      SpreadsheetApp.flush();
    }
    return {count:changes.length};
  }
  if (op==='recover' || op==='undoEdit' || op==='inspectEdit') {
    const item=mgHistory_().find(x=>x.key===req.id);
    if (!item) throw Error('版本已過期');
    const exists=txExists_(item.id);
    if (op==='recover' && (item.action!=='刪除' || exists)) throw Error('已復原或交易仍存在');
    if (op!=='recover' && (item.action!=='修改前' || !exists)) throw Error('請先確認交易仍存在');
    const {row,items}=mgUnpack_(mgJournal_(false).getRange(item.index,9).getValue());
    if (String(row[0])!==String(item.id) || !getAccounts_().some(a=>a.name===row[8]) ||
      (row[2]==='振替' && !getAccounts_().some(a=>a.name===row[9]))) throw Error('請先確認原帳戶仍存在');
    if (op==='inspectEdit') {
      const live=readRows_(SH.TX).find(r=>String(r[0])===String(item.id));
      const label=r=>[fmtDate_(r[1]),r[2],r[5],r[4],r[8],r[11],r[7],r[14]].filter(Boolean).join(' · ');
      return {revision,now:label(live),before:label(row),itemCount:items.length};
    }
    if (op==='undoEdit' && req.revision!==revision) throw Error('交易已變動，請重新核對');
    mgSave_(ss,current,'復原交易前');
    if (op==='undoEdit') mgBefore_(item.id,'修改前');
    if (row[16]) row[16]=new Date(row[16]);
    writeLedgerRows_(row,items);
    return {ok:true};
  }
  if (!['preview','restore','download'].includes(op)) throw Error('未知的管理操作');
  const sheet=mgVault_(ss,false);
  const target=mgLoad_(ss,sheet,mgList_(sheet).find(x=>x.id===req.id));
  if (op==='download') return target;
  const targetHash=mgDigest_(target);
  if (op==='preview') {
    const byId=data=>new Map(data.sheets[SH.TX].filter(r=>r[0]).map(r=>[String(r[0]),JSON.stringify(r)]));
    const a=byId(current), b=byId(target);
    return {revision,targetHash,added:[...b.keys()].filter(k=>!a.has(k)).length,
      removed:[...a.keys()].filter(k=>!b.has(k)).length,
      changed:[...a.keys()].filter(k=>b.has(k)&&a.get(k)!==b.get(k)).length,
      tables:Object.keys(current.sheets).filter(k=>mgDigest_(current.sheets[k])!==mgDigest_(target.sheets[k])),
      settings:mgDigest_(current.settings)!==mgDigest_(target.settings)};
  }
  if (req.revision!==revision || req.targetHash!==targetHash) throw Error('資料已變動，請重新預覽');
  mgRestore_(ss,current,target);
  return {ok:true};
}
function mgBefore_(id,action) {
  const row=readRows_(SH.TX).find(r=>String(r[0])===String(id));
  if (row) mgRemember_(row,readRows_(SH.ITEMS).filter(r=>String(r[0])===String(id)),action);
}
function deleteTx_(id) {
  if (!id) throw Error('缺少交易 ID');
  mgBefore_(id,'刪除');
  return mgDeleteOriginal_(id);
}
function addTx_(tx,replace) {
  if (replace && tx && tx.id) mgBefore_(tx.id,'修改前');
  return mgAddOriginal_(tx,replace);
}

// Editor-only permission check. This function is not registered in API.
function ikuraCheckAccess() {
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  SpreadsheetApp.openById(ss.getId()).getName();
  return mgTimers_().length;
}
