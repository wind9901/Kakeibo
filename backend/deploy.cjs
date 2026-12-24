const fs = require('node:fs');
const vm = require('node:vm');
const upgrade = require('./upgrade.js');
const helper = fs.readFileSync(__dirname + '/write.gs','utf8').trim();
class DeploymentError extends Error {}
const check = (value, error) => { if (!value) throw new DeploymentError(error); };
function diagnostic(e) {
  if (e instanceof DeploymentError) return e.message;
  if (e.name === 'TimeoutError') return '連線逾時，請重試';
  if (e.message === 'fetch failed') return '無法連線至 Google，請檢查網路';
  return '部署中止，未預期的錯誤';
}
const snapshot = project => JSON.stringify(project.files.map(({name,type,source='' }) =>
  [name,type,source.replace(/\r\n/g,'\n')]).sort((a,b)=>a[0].localeCompare(b[0])));
function prepare(project) {
  const files = project.files.map(({name,type,source='' })=>({name,type,source}));
  const management = fs.readFileSync(__dirname + '/Management.gs','utf8').trim();
  const installed = files.find(x=>x.name==='IKURA_Management');
  const candidates = files.filter(f=>f.type==='SERVER_JS' && f!==installed && /function (?:addTx_|mgAddOriginal_)\(/.test(f.source));
  check(candidates.length===1 && files.some(f=>f.name==='appsscript' && f.type==='JSON'),'找不到唯一的 Kakeibo 主程式或 manifest');
  const f = candidates[0];
  check(['function doPost(', 'function push_(', 'ai-kakeibo'].every(x=>f.source.includes(x)), '非預期專案');
  if (!f.source.includes('function writeLedgerRows_(')) {
    try { f.source = upgrade(f.source,helper); }
    catch (e) {
      if (e.message.startsWith('版本不符或已更新')) throw new DeploymentError(e.message);
      throw new DeploymentError('後端程式轉換失敗');
    }
  }
  else {
    const marker = '// 原地更新，品項和交易列都保留舊值';
    const at = f.source.indexOf(marker);
    check(at>=0 && f.source.includes('writeLedgerRows_(mainRow, itemRows)') &&
      /function ledgerLock_\(fn\) \{[^{}]*try \{ return fn\(\); \}\s*finally \{ lock.releaseLock\(\); \}\s*\}\s*$/.test(f.source),'後端版本不符，停止更新');
    // Do not discard edits to the helper. Future revisions must migrate known versions explicitly.
    check(f.source.slice(at).replace(/\r\n/g,'\n').trim()===helper,'輔助函式不同，請先新增遷移步驟');
  }
  if (!installed) {
    function patch(a,b) {
      check(f.source.split(a).length===2, '管理中心版本不符，請核對 '+a);
      f.source=f.source.replace(a,()=>b);
    }
    patch('const API = {', 'const API = {\n  manage: req => ledgerLock_(() => mgManage_(req)),');
    patch('settings: settings_(),', 'settings: settings_(), storeRules: mgRules_(),');
    patch('function addTx_(tx, replace)', 'function mgAddOriginal_(tx, replace)');
    patch('function deleteTx_(id)', 'function mgDeleteOriginal_(id)');
    files.push({name:'IKURA_Management',type:'SERVER_JS',source:management});
  } else {
    check(installed.source.replace(/\r\n/g,'\n').trim()===management && f.source.includes('mgManage_(req)'), '管理中心版本不同，請先核對變更');
  }
  for (const [index,file] of files.entries()) if (file.type==='SERVER_JS') {
    try { new vm.Script(file.source); }
    catch (e) {
      const line = /^evalmachine\.<anonymous>:(\d+)/.exec(e.stack)?.[1] || '?';
      throw new DeploymentError('語法檢查失敗，檔案序號 '+(index+1)+'，第 '+line+' 行');
    }
  }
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
  // The read endpoint can briefly serve the previous deployment after a successful PUT.
  for (const delay of [0,1500,3000,6000,12000]) {
    if (delay) await new Promise(resolve=>setTimeout(resolve,delay));
    const observed=await current();
    if (observed===v) return '已更新 v'+version+' → v'+v;
    check(observed===version,'部署版本已被其他操作更改');
  }
  throw new DeploymentError('請核對遠端部署版本');
}
async function main() {
  if (!process.env.CONFIG && process.env.GITHUB_EVENT_NAME==='push' && process.env.APPLY!=='true') return console.log('尚未設定 Google 授權，僅執行測試');
  check(process.env.CONFIG,'尚未設定 KAKEIBO_GAS');
  const {script,id,credentials}=JSON.parse(process.env.CONFIG);
  check([script,id].every(x=>typeof x==='string' && /^[\w-]{20,}$/.test(x)),'ID 格式錯誤');
  const request=async(url,opts)=>{
    const stage = url.includes('oauth2.googleapis.com') ? '更新 Google 授權' :
      url.includes('/deployments/') ? '核對或更新部署' : url.includes('/versions') ? '建立版本' : '讀寫專案';
    const res=await fetch(url,{...opts,signal:AbortSignal.timeout(60000)});
    check(res.ok,stage+' Google API HTTP '+res.status);
    return res.json();
  };
  const {client_id,client_secret,refresh_token}=credentials;
  const token=await request('https://oauth2.googleapis.com/token',{method:'POST',
    body:new URLSearchParams({client_id,client_secret,refresh_token,grant_type:'refresh_token'})});
  const api=(path,method='GET',body)=>request('https://script.googleapis.com/v1/projects/'+script+path,{
    method,headers:{Authorization:'Bearer '+token.access_token,'Content-Type':'application/json'},body:JSON.stringify(body)});
  console.log(await run(api,id,process.env.APPLY==='true'));
}
module.exports={run,prepare,diagnostic};
if(require.main===module) main().catch(e=>{
  console.error('部署中止：'+diagnostic(e));
  process.exitCode=1;
});
