const assert=require('node:assert/strict');
const sample=require('./backend.cjs').replace('addTx_(tx,replace)','addTx_(tx, replace)')+
  '\nconst API = {}; function deleteTx_(id){} function pull_(){return {settings: settings_(),}}';
const {run}=require('../backend/deploy.cjs');
async function test(){
  const files=[{name:'Code',type:'SERVER_JS',source:sample+'\n// ai-kakeibo\nfunction doPost(){} function push_(){}'},
    {name:'appsscript',type:'JSON',source:'{}'},{name:'Other',type:'HTML',source:'hello'}];
  let head={files}, version=7, writes=0, stale=false;
  const versions={7:head};
  async function api(path,method='GET',body){
    if(method!=='GET') writes++;
    if(path==='/deployments/original'){
      if(method==='PUT') {version=body.deploymentConfig.versionNumber;stale=true;}
      else if(stale){stale=false;return {deploymentId:'original',deploymentConfig:{versionNumber:7},entryPoints:[{entryPointType:'WEB_APP'}]};}
      return {deploymentId:'original',deploymentConfig:{versionNumber:version},entryPoints:[{entryPointType:'WEB_APP'}]};
    }
    if(path==='/content'){
      if(method==='PUT') head=body;
      return head;
    }
    if(path==='/versions' && method==='POST'){versions[8]=head;return {versionNumber:8};}
    if(path.startsWith('/content?versionNumber=')) return versions[path.split('=')[1]];
    throw Error(path);
  }
  await run(api,'original',false);
  assert.equal(writes,0);
  head={files:files.slice(0,2)};
  await assert.rejects(run(api,'original',true),/未部署/);
  assert.equal(writes,0);
  head=versions[7];
  await run(api,'original',true);
  assert.equal(version,8);
  assert.deepEqual(head.files.slice(1,3),files.slice(1));
  await run(api,'original',true);
  assert.equal(writes,3);
  console.log('Deployment PASS');
}
test().catch(e=>{console.error(e);process.exitCode=1});

const {prepare,diagnostic}=require('../backend/deploy.cjs');
assert.equal(diagnostic(Error('private project details')), '部署中止，未預期的錯誤');
const fixture = source=>({files:[
  {name:'appsscript',type:'JSON',source:'{}'},
  {name:'Blank',type:'SERVER_JS'},
  {name:'Code',type:'SERVER_JS',source:sample+'\n// ai-kakeibo\nfunction doPost(){} function push_(){}'+source}
]});
assert.equal(prepare(fixture('')).files[1].source,'');
assert.throws(()=>prepare(fixture(' private invalid syntax')),e=>
  diagnostic(e).includes('語法檢查失敗') && !diagnostic(e).includes('private'));
const altered=fixture('');
altered.files[2].source=altered.files[2].source.replace('deleteTx_(tx.id)','private');
assert.throws(()=>prepare(altered),e=>diagnostic(e).includes('版本不符') && !diagnostic(e).includes('private'));
