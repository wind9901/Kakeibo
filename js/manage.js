'use strict';
// 帳本管理中心。所有金額按原幣顯示，品牌規則不改寫歷史交易。
const management = (() => {
  const box = () => $('#manage');
  const key = s => norm(s).replace(/[\s・.\-－_]/g, '');
  const rules = () => S.meta.storeRules || [];
  function rule(name) {
    const k = key(name);
    return k && rules().find(r => r.names.some(n => key(n) === k));
  }
  function category(name) {
    const c = rule(name)?.category;
    return c && cats('支出').some(x => x.name === c) ? c : '';
  }
  const fmt = t => new Date(t).toLocaleString('zh-TW', {hour12:false});
  const btn = (action,label,style='') => `<button class="mg-btn ${style}" data-mg="${action}">${label}</button>`;
  const hint = text => `<p class="mg-hint">${text}</p>`;
  const line = (title,detail,action='') => `<div class="mg-line"><div><b>${title}</b><small>${detail}</small></div>${action}</div>`;
  const card = html => '<section class="mg-card">'+html+'</section>';
  const jump = (id,ico,title,detail) => `<button class="mg-link" data-mg="${id}"><i>${icon(ico)}</i><span><b>${title}</b><small>${detail}</small></span><strong>›</strong></button>`;
  let handlers = {}, running = false;
  function draw(html, actions, home=false) {
    handlers = {home:open,...actions};
    box().innerHTML = (home?'':btn('home','‹ 管理中心','back'))+html;
    $('#set-panes').scrollTop=0;
    box().onclick = async e => {
      const b=e.target.closest('[data-mg]');
      if (!b || running) return;
      running=true;
      try { await handlers[b.dataset.mg](); }
      catch (err) { busy(false); await askConfirm(err.message || '操作失敗', {alert:true}); }
      finally { running=false; }
    };
  }
  function open() {
    const count = new Set(S.txs.map(t=>t.store).filter(Boolean)).size;
    draw(`<div class="mg-top"><small>本機帳本 · 台灣與日本</small><strong>${S.txs.length.toLocaleString()} <em>筆交易</em></strong>
      <span>${count} 個店名　·　${S.ext?.length||0} 筆待確認</span></div>`+
      card(jump('audit','check','資料健康檢查','檢查日期、重複交易、帳戶與品項')+
        jump('shops','pin','店家智慧管理',`${rules().length} 組品牌規則 · 消費排行與分類`))+
      card(jump('backup','cloud','備份與復原','手動備份、每日排程與還原預覽')+
        jump('trash','history','回收桶與異動紀錄','查看近 30 天的刪除與修改前紀錄'))+
      card(line(S.syncErr?'同步失敗':S.ops.length?`${S.ops.length} 筆待同步`:'同步狀態',
        esc(S.syncErr || (S.lastSync?'上次同步 '+fmt(S.lastSync):'尚未同步')),btn('sync','同步'))),
      {audit,shops,backup,trash,sync:async()=>{await sync(true);open();}},true);
  }
  async function call(task, data={}) {
    if (!canOnline() || !S.meta.sheetUrl) throw Error('請先連線並同步 Google 試算表');
    if (S.syncing || S.invLoading || (await DB.all('ops')).length) throw Error('請先完成同步，再管理雲端帳本');
    busy(true,'正在處理帳本…');
    try { return await api('manage',{task,book:S.meta.sheetUrl,...data},180000); }
    finally { busy(false); }
  }
  async function refresh(full=false) {
    if (full) {
      S.prefs.accOrder=[]; S.prefs.defaultPay='';
      S.reports=[]; await persist('reports');
      S.inv={lots:[],prices:{},fx:{},history:[],updated:'',fetched:0};
      await persist('inv');
    }
    await sync();
    if (S.syncErr || S.syncing) throw Error('雲端已更新，請稍後重新同步');
    if (full) {
      S.reports=await api('reports'); await persist('reports');
      await invLoad(false);
    }
  }
  function inspect() {
    const issues = new Map(), seen = new Map(), accounts = new Set(S.meta.accounts.map(a=>a.name));
    function add(title,t) {
      if (!issues.has(title)) issues.set(title,new Set());
      issues.get(title).add(t);
    }
    for (const t of S.txs) {
      const date = new Date(t.date+'T00:00:00Z');
      if (!Number.isFinite(+date) || date.toISOString().slice(0,10)!==t.date) add('日期無效',t);
      if (!accounts.has(t.account) || (t.type==='振替' && (!accounts.has(t.toAccount)||t.account===t.toAccount))) add('帳戶異常',t);
      if (!(t.original>0) || (t.type==='振替' && !(t.toAmount>0))) add('金額異常',t);
      if (t.currency==='TWD' && (!(t.rate>0) || Math.abs(t.original*t.rate-t.jpy)>1)) add('請核對匯率',t);
      if (!(cats(t.type)||[]).some(c=>c.name===t.category)) add('分類不在清單',t);
      if (t.items?.length && Math.abs(t.items.reduce((n,i)=>n+Number(i.subtotal||0),0)-t.original)>.01) add('品項與總額不同（可能含稅或折扣）',t);
      const k=JSON.stringify([t.date,t.type,t.account,t.toAccount||'',t.currency,t.original,key(t.store),t.category]);
      if (seen.has(k) && (!t.group || t.group!==seen.get(k).group)) {
        add('疑似重複，請逐筆核對',seen.get(k)); add('疑似重複，請逐筆核對',t);
      }
      seen.set(k,t);
    }
    return issues;
  }
  function audit(scan) {
    const issues=inspect(), actions={scan:async()=>audit(await call('scan'))};
    let html=card(line('本機交易檢查',`共 ${S.txs.length} 筆 · ${issues.size} 類提醒`,btn('again','重查')));
    actions.again=()=>audit();
    html+=card(line('試算表原始資料','檢查日期格式、重複 ID 和孤立品項',btn('scan','檢查','primary')));
    if (scan) {
      const {dates,invalid,repeated,orphans}=scan;
      html+=card(line('可統一格式的日期',dates.length+' 列',dates.length?btn('fix','預覽修正'):'')+
        [ ['無效日期',invalid],['交易 ID 重複',repeated],['品項缺少交易',orphans] ].map(([name,rows])=>
          line(name,rows.length?'列號 '+esc(rows.join('、')):'未發現')).join(''));
      actions.fix=()=> {
        draw(card(line('日期修正預覽',`共 ${dates.length} 列 · 先建立雲端備份`,btn('apply','確認修正','primary'))+
          dates.map(d=>line(esc(d.name)+' #'+d.row,esc(d.from)+' → '+esc(d.date))).join('')),{
          apply:async()=>{await call('fix',{revision:scan.revision}); await refresh(); audit(await call('scan')); toast('日期已更新');}
        });
      };
    }
    let i=0;
    for (const [name,list] of issues) {
      html+=`<details class="mg-card"><summary>${esc(name)} · ${list.size} 筆</summary>`;
      for (const t of list) {
        const id='tx'+i++;
        actions[id]=()=>{closeSheet('set');openTx(t.id);};
        html+=line(esc(t.store||t.category)+' · '+esc(money(t.original,t.currency)),esc(t.date+' · '+t.account+' '+(t.note||'')),btn(id,'核對'));
      }
      html+='</details>';
    }
    draw(html+hint('僅提示可疑紀錄，不會自動刪除。待確認交易不列入本機檢查。'),actions);
  }

  function shops() {
    const groups=new Map(), variants=new Map();
    for (const t of S.txs) {
      if (!t.store || t.type!=='支出') continue;
      const brand=rule(t.store)?.brand || t.store;
      if (!groups.has(brand)) groups.set(brand,[]);
      groups.get(brand).push(t);
      const k=key(t.store);
      if (!variants.has(k)) variants.set(k,new Set());
      variants.get(k).add(t.store);
    }
    const suggestions=[...variants.values()].filter(names=>names.size>1 && !rule([...names][0]));
    const actions={create:()=>editRule()};
    function list(items,fn,prefix) {
      return items.map((item,i)=>{ const id=prefix+i; return fn(item,(label,action)=>{actions[id]=action;return btn(id,label);}); }).join('');
    }
    let html=card(line('品牌與別名',`${rules().length} 組 · 保留原始交易與分店名稱`,btn('create','新增','primary'))+
      list(rules(),(r,button)=>line(esc(r.brand),esc([r.category,...r.names].filter(Boolean).join(' · ')),button('編輯',()=>editRule(r))),'rule'));
    if (suggestions.length) html+=card(line('建議合併','忽略全半形、空白與部分標點後相同')+
      list(suggestions,(names,button)=>line(esc([...names].join('、')),'',button('整理',()=>editRule(null,[...names]))),'merge'));
    const ranked=[...groups].sort((a,b)=>b[1].length-a[1].length);
    html+=card(line('消費次數排行','全部期間 · 按原幣分開計算')+
      '<input id="mg-query" type="search" placeholder="搜尋品牌或原始店名">'+
      '<div id="mg-ranks">'+list(ranked,([name,rows],button)=>{
        const totals=new Map(),months=new Map(),branches=new Map();
        for(const t of rows) {
          totals.set(t.currency,(totals.get(t.currency)||0)+t.original);
          const m=t.date.slice(0,7)+' '+t.currency;
          months.set(m,(months.get(m)||0)+t.original);
          branches.set(t.store,(branches.get(t.store)||0)+1);
        }
        return `<details><summary>${esc(name)} · ${rows.length} 筆<small>${[...totals].map(([c,n])=>esc(money(n,c))).join(' ／ ')}</small></summary>`+
          line('最近消費',esc(rows[0].date),button('整理',()=>editRule(rule(rows[0].store),[...branches.keys()])))+
          [...branches].map(([n,count])=>line(esc(n),count+' 筆')).join('')+
          [...months].map(([m,n])=>line(esc(m.slice(0,7)),esc(money(n,m.slice(8))))).join('')+'</details>';
      },'rank')+'</div>');
    draw(html,actions);
    $('#mg-query').oninput=e=>$$('#mg-ranks details').forEach(d=>d.hidden=!norm(d.textContent).includes(norm(e.target.value)));
  }
  function editRule(old,selected=[]) {
    const previous=rules();
    const names=[...new Set([...S.txs.map(t=>t.store),...S.meta.stores.map(s=>s.name),...(old?.names||[])].filter(Boolean))];
    const checked=new Set(old?.names||selected);
    const choices=names.filter(n=>!rule(n)||rule(n)===old).sort((a,b)=>Number(checked.has(b))-Number(checked.has(a)));
    const html=card(line('店家規則','用於明細搜尋、收據和對帳的預設分類。相同拼法的全半形、空格與連字號會一起套用。')+
      `<label>品牌名稱<input id="mg-brand" maxlength="60" value="${esc(old?.brand||selected[0]||'')}"></label>
      <label>預設支出分類<select id="mg-cat"><option value="">沿用原分類判斷</option>${cats('支出').map(c=>`<option ${c.name===old?.category?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label>加入其他別名（每行一個）<textarea id="mg-extra" rows="2"></textarea></label>
      <input id="mg-filter" type="search" placeholder="篩選現有店名">
      <div id="mg-choices">${choices.map((n,i)=>`<label><input type="checkbox" value="${i}" ${checked.has(n)?'checked':''}>${esc(n)}</label>`).join('')}</div>`+
      btn('save','儲存規則','primary')+btn('cancel','取消')+(old?btn('remove','解除合併','danger'):''));
    async function save(remove) {
      const next=previous.filter(r=>r!==old);
      if (!remove) {
        const brand=$('#mg-brand').value.trim();
        const names=[...new Set([brand,...$$('#mg-choices input:checked').map(x=>choices[x.value]),...$('#mg-extra').value.split('\n').map(n=>n.trim())].filter(Boolean))];
        if (!brand || names.some(n=>!key(n))) throw Error('請填寫有效的品牌與店名');
        if (names.some(n=>rule(n) && rule(n)!==old)) throw Error('店名已屬於其他品牌，請先編輯原規則');
        next.push({brand,names,category:$('#mg-cat').value});
        if (!await askConfirm(`將以下名稱歸入「${brand}」並先備份？\n${names.join('、')}`)) return;
      } else if (!await askConfirm('解除品牌規則？原始交易會保留。')) return;
      const result=await call('rules',{rules:next,previous});
      S.meta.storeRules=result.rules; await persist('meta'); shops(); toast('店家規則已更新');
    }
    draw(html,{save:()=>save(false),remove:()=>save(true),cancel:shops});
    $('#mg-filter').oninput=e=>$$('#mg-choices label').forEach(l=>l.hidden=!norm(l.textContent).includes(norm(e.target.value)));
  }
  async function backup() {
    const {entries,daily}=await call('list');
    const actions={
      save:async()=>{await call('save'); await backup(); toast('備份已建立');},
      toggle:async()=>{
        if (!await askConfirm(daily?'停止每日備份？既有備份會保留。':'每天凌晨 3 點至 4 點（指令碼時區）在 Google Drive 的獨立試算表備份？')) return;
        await call('schedule',{enabled:!daily}); await backup();
      }
    };
    let html=card(line('雲端備份','僅包含已同步資料',btn('save','立即備份','primary'))+
      line('每日自動備份',daily?'已開啟 · 凌晨 3 點時段':'未開啟',btn('toggle',daily?'停用':'開啟')))+
      hint('首次建立時會在 Google Drive 新增「IKURA 帳本備份」。涵蓋交易、品項、帳戶、分類、店家、出差、持股、報告及帳本設定。不含金鑰、照片、草稿、回收桶與裝置偏好。')+
      hint('手動備份保留至自行移除。自動備份保留 30 天，另保留每週一份約 12 週、每月一份約 12 個月。JSON 含財務資料，請妥善保存。');
    html+=card(entries.length ? entries.map(({id,time,reason,count},i)=>{
      actions['file'+i]=async()=>{
        const data=await call('download',{id});
        await saveFile('IKURA-'+time+'.json',JSON.stringify(data),'application/json');
      };
      actions['preview'+i]=async()=>{
        const p=await call('preview',{id});
        const summary=`交易新增 ${p.added} 筆、移除 ${p.removed} 筆、變更 ${p.changed} 筆`;
        const tables=[...p.tables,...(p.settings?['帳本設定']:[])];
        if (!tables.length) return toast('與目前帳本相同');
        const answer=await askText(`還原至 ${fmt(time)}\n${summary}\n覆蓋範圍：${tables.join('、')}\n請先同步其他裝置並暫停編輯。將先備份目前帳本。輸入「還原」確認。`,'',{ok:'還原',danger:true});
        if (answer!=='還原') return;
        await call('restore',{id,revision:p.revision,targetHash:p.targetHash});
        await refresh(true); await backup(); toast('已還原，請同步其他裝置');
      };
      return line(esc(fmt(time)),esc(reason)+' · '+Number(count)+' 筆',btn('file'+i,'JSON')+btn('preview'+i,'還原預覽'));
    }).join(''):line('尚無備份','按「立即備份」保存第一份帳本'));
    draw(html,actions);
  }
  async function trash() {
    const {history}=await call('history');
    const actions={}, present=new Set([...S.txs,...(S.ext||[])].map(t=>t.id));
    let html=hint('保留近 30 天由 App 同步刪除或修改前的交易。直接改試算表、尚未上傳的紀錄不在此列。');
    for (const title of ['回收桶','異動紀錄']) {
      const deleted=title==='回收桶';
      const listed=new Set();
      const list=history.filter(x=>{
        const inTrash=x.action==='刪除' && !present.has(String(x.id)) && !listed.has(x.id);
        if (inTrash) listed.add(x.id);
        return inTrash===deleted;
      });
      html+=card(line(title,list.length+' 筆')+list.map(x=>{
        const edit=x.action==='修改前' && present.has(String(x.id));
        const label=esc(x.date)+' · '+esc(x.type)+' '+esc(money(x.amount,x.currency));
        const action='recover'+x.index;
        actions[action]=async()=>{
          if (edit) {
            const prev=await call('inspectEdit',{id:x.key});
            if (!await askConfirm(`現在：${prev.now}\n修改前：${prev.before}\n將先備份，再覆蓋整筆交易及其品項（舊版 ${prev.itemCount} 項）。`,{ok:'還原舊版',danger:true})) return;
            await call('undoEdit',{id:x.key,revision:prev.revision});
            await refresh(); await trash(); toast('交易已還原'); return;
          }
          if (!await askConfirm(`復原 ${x.date} 的${x.type} ${money(x.amount,x.currency)} 及相關品項？會先備份目前帳本。`)) return;
          await call('recover',{id:x.key}); await refresh(); await trash(); toast('已復原交易');
        };
        return line(label,esc(x.action+' · '+fmt(x.time)+' · '+x.id),deleted?btn(action,'復原'):edit?btn(action,'比較版本'):'');
      }).join(''));
    }
    draw(html,actions);
  }
  return {open,rule,category,inspect};
})();
