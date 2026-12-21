const fs = require('node:fs');
const vm = require('node:vm');
const upgrade = require('./upgrade.js');
const helper = fs.readFileSync(__dirname + '/write.gs','utf8').trim();
const check = (value, error) => { if (!value) throw Error(error); };
const snapshot = project => JSON.stringify(project.files.map(({name,type,source}) =>
  [name,type,source.replace(/\r\n/g,'\n')]).sort((a,b)=>a[0].localeCompare(b[0])));
function prepare(project) {
  const files = project.files.map(({name,type,source})=>({name,type,source}));
  const candidates = files.filter(f=>f.type==='SERVER_JS' && /function addTx_\(/.test(f.source));
  check(candidates.length===1 && files.some(f=>f.name==='appsscript' && f.type==='JSON'),'找不到唯一的 Kakeibo 主程式或 manifest');
  const f = candidates[0];
  check(['function doPost(', 'function push_(', 'ai-kakeibo'].every(x=>f.source.includes(x)), '非預期專案');
  if (!f.source.includes('function writeLedgerRows_(')) f.source = upgrade(f.source,helper);
  else {
    const marker = '// 原地更新，品項和交易列都保留舊值';
    const at = f.source.indexOf(marker);
    check(at>=0 && f.source.includes('writeLedgerRows_(mainRow, itemRows)') &&
      /function ledgerLock_\(fn\) \{[^{}]*try \{ return fn\(\); \}\s*finally \{ lock.releaseLock\(\); \}\s*\}\s*$/.test(f.source),'後端版本不符，停止更新');
    // Do not discard edits to the helper. Future revisions must migrate known versions explicitly.
    check(f.source.slice(at).replace(/\r\n/g,'\n').trim()===helper,'輔助函式不同，請先新增遷移步驟');
  }
  for (const file of files) if (file.type==='SERVER_JS') new vm.Script(file.source);
  return {files};
}
async function run(api,id,apply) {
  const deployment = '/deployments/'+id;
  const current = async () => {
    const d = await api(deployment);
    check(d.deploymentId===id && d.deploymentConfig?.versionNumber && d.entryPoints?.some(e=>e.entryPointType==='WEB_APP'),'指定的部署並非已發布的網頁應用程式');
    return d.deploymentConfig.versionNumber;
  };
  const version = await current();
  const live = await api('/content?versionNumber='+version);
  const head = await api('/content');
  const next = prepare(live);
  const desired = snapshot(next);
  const dirty = snapshot(head)!==snapshot(live);
  check(!dirty || snapshot(head)===desired,'有其他未部署的變更，停止更新');
  if (desired===snapshot(live)) return '已是最新版本 v'+version;
  if (!apply) return '檢查通過，未寫入。原版本 v'+version;
  check(await current()===version && snapshot(await api('/content'))===snapshot(head),'專案已變動');
  if (!dirty) await api('/content','PUT',next);
  check(snapshot(await api('/content'))===desired,'儲存後內容不一致');
  const description='Kakeibo '+(process.env.GITHUB_SHA||'local').slice(0,12);
  const v=(await api('/versions','POST',{description})).versionNumber;
  check(v && snapshot(await api('/content?versionNumber='+v))===desired && await current()===version,'版本驗證失敗');
  await api(deployment,'PUT',{deploymentConfig:{versionNumber:v,manifestFileName:'appsscript',description}});
  check(await current()===v,'請核對遠端部署版本');
  return '已更新 v'+version+' → v'+v;
}
async function main() {
  if (!process.env.CONFIG && process.env.GITHUB_EVENT_NAME==='push' && process.env.APPLY!=='true') return console.log('尚未設定 Google 授權，僅執行測試');
  check(process.env.CONFIG,'尚未設定 KAKEIBO_GAS');
  const {script,id,credentials}=JSON.parse(process.env.CONFIG);
  check([script,id].every(x=>typeof x==='string' && /^[\w-]{20,}$/.test(x)),'ID 格式錯誤');
  const request=async(url,opts)=>{
    const res=await fetch(url,{...opts,signal:AbortSignal.timeout(60000)});
    check(res.ok,'Google API HTTP '+res.status);
    return res.json();
  };
  const {client_id,client_secret,refresh_token}=credentials;
  const token=await request('https://oauth2.googleapis.com/token',{method:'POST',
    body:new URLSearchParams({client_id,client_secret,refresh_token,grant_type:'refresh_token'})});
  const api=(path,method='GET',body)=>request('https://script.googleapis.com/v1/projects/'+script+path,{
    method,headers:{Authorization:'Bearer '+token.access_token,'Content-Type':'application/json'},body:JSON.stringify(body)});
  console.log(await run(api,id,process.env.APPLY==='true'));
}
module.exports={run,prepare};
if(require.main===module) main().catch(e=>{
  console.error(/^(Google API HTTP \d+|[\u3400-\u9fff，。 A-Z_]+)$/.test(e.message)?e.message:'部署中止，請核對授權、專案及程式版本');
  process.exitCode=1;
});
