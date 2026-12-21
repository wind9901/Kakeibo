from pathlib import Path
import json
base = Path(__file__).resolve().parent
html = """<!doctype html><html lang="zh-Hant"><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'">
<title>Kakeibo ｜ 更新 Code.gs</title>
<style>body{max-width:760px;margin:6vh auto;padding:20px;color:#164046;background:#f5faf8;font:17px/1.7 system-ui}textarea{width:100%;height:34vh;border:1px solid #98b9b3;border-radius:10px}button{font:inherit;background:#075953;color:white;border:0;border-radius:8px;padding:9px 18px;margin:12px 8px 0 0}button:disabled{opacity:.4}p{overflow-wrap:anywhere}</style>
<h1>Kakeibo ｜ 更新 Code.gs</h1>
<p>先備份原始程式和試算表。貼上完整的 v4.17 後端程式。所有處理都在本機執行，不會上傳資料。</p>
<textarea id="src" spellcheck="false" placeholder="在這裡貼上原始 Code.gs"></textarea>
<button id="run">產生修正版</button><button disabled id="save">下載 Code.gs</button>
<p id="msg" role="status"></p>
<p>在測試用試算表副本驗證新增、修改、品項和同步重試。確認後再替換正式 Apps Script 的 Code.gs，從「部署 → 管理部署作業 → 編輯 → 新版本」更新原部署。</p>
<script>
""" + (base/'upgrade.js').read_text() + '\nconst helper = ' + json.dumps((base/'write.gs').read_text()) + """;
const src=document.querySelector('#src'),save=document.querySelector('#save'),msg=document.querySelector('#msg');
let output='';
src.oninput=()=>{output='';save.disabled=true;msg.textContent=''};
document.querySelector('#run').onclick=()=>{
  src.oninput();
  try {
    output=upgrade(src.value,helper);
    save.disabled=false;
    msg.textContent='已產生修正版。下載後請先在副本測試。';
  } catch(e){msg.textContent=e.message}
};
save.onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([output],{type:'text/plain;charset=utf-8'}));
  a.download='Code.gs';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
</script></html>"""
(base/'Kakeibo-upgrade.html').write_text(html)
