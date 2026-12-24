"""Run with python tests/regression.py using Playwright and system Chromium."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from shutil import which
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=root))
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path=which('chromium'))
    context = browser.new_context()
    page = context.new_page()
    page.on('pageerror', lambda error: print('page error', error))
    page.route('https://**/*', lambda route: route.abort())
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.wait_for_function('DB.db && navigator.serviceWorker.controller')
    # Read the actual desktop selection colors after switching panes and themes.
    contrast = page.evaluate("""() => {
      openSettings('conn');
      const luminance = rgb => rgb.match(/[0-9]+/g).slice(0,3).reduce((sum,v,i) => {
        const c = Number(v)/255;
        return sum + [0.2126,0.7152,0.0722][i]*(c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
      },0);
      const items = $$('.set-nav .set-item[data-pane]');
      if (!items.length) throw Error('desktop menu missing');
      let min = Infinity;
      for (const [theme] of THEMES) for (const mode of ['light','dark']) {
        applyLook({theme,mode});
        for (const item of items) {
          item.click();
          if (!item.classList.contains('on')) throw Error(item.dataset.pane);
          const bg = luminance(getComputedStyle(item).backgroundColor);
          for (const el of $$('.lbl,.v,.chev,i svg',item)) {
            const fg = luminance(getComputedStyle(el).color);
            min = Math.min(min,(Math.max(bg,fg)+0.05)/(Math.min(bg,fg)+0.05));
          }
        }
      }
      applyLook(); closeSheet('set');
      return min;
    }""")
    print('Desktop settings minimum contrast', contrast)
    assert contrast >= 4.5
    pdf = page.pdf()
    page.set_viewport_size({'width':390,'height':844})
    page.evaluate("""() => {
      S.txs = ['CAFE-A','ＣＡＦＥ A'].map((store,id)=>({
        id:String(id), date:'2026-12-23', type:'支出', currency:'JPY', store, account:'現金',
        original:500,jpy:500,category:'餐飲'
      }));
      window.oldApi=api;
      S.conn={url:'mock',token:'mock'}; S.meta.sheetUrl='fake';
      api=async (action,payload)=>{
        if(action!=='manage') throw Error('mock only');
        if(payload.task==='rules') return {rules:payload.rules};
        if(payload.task==='list') return {entries:[],daily:false};
        if(payload.task==='history') return {history:[]};
        if(payload.task==='scan') return {dates:[],invalid:[],repeated:[],orphans:[]};
        throw Error('unexpected action');
      };
      openSettings('manage');
    }""")
    def click(action):
        page.locator(f'#manage [data-mg="{action}"]').click(timeout=4000)
    page.wait_for_timeout(400)
    page.screenshot(path='/tmp/ikura-management.png')
    click('audit')
    click('scan')
    assert page.locator('#manage').get_by_text('疑似重複',exact=False).count()
    click('home')
    click('shops')
    click('merge0')
    page.fill('#mg-brand','My cafe')
    page.select_option('#mg-cat', label='餐飲')
    click('save')
    page.click('#dlg-ok',timeout=3000)
    page.wait_for_selector('[data-mg="rule0"]',timeout=3000)
    assert page.evaluate("txMatcher('My cafe')(S.txs[0]) && management.category('cafe-a')==='餐飲' && S.txs[0].store==='CAFE-A'")
    click('home')
    click('backup')
    page.wait_for_selector('[data-mg="toggle"]',timeout=3000)
    click('home')
    click('trash')
    click('home')
    page.evaluate("""()=>{ closeSheet('set'); api=window.oldApi; S.txs=[]; S.conn={url:'',token:''}; }""")
    page.evaluate("""async () => {
      const check = (ok, reason) => { if (!ok) throw Error(reason); };
      const row = id => ({id, date:'2026-01-01', type:'支出', original:1, jpy:1});
      const dates = [...Array(7).fill('2026/12/17'), '2026-12-17', ...Array(5).fill('2026-12-22'), '2026/1/2'];
      await DB.editLedger(tx => dates.forEach((date,i)=>tx.put({...row(String(i)),date,currency:'JPY',category:'其他'})));
      await reload();
      renderHome();
      check([...document.querySelectorAll('#recent [data-id]')].slice(0,5).every(el=>Number(el.dataset.id)>=8 && Number(el.dataset.id)<=12), 'recent order');
      check(S.txs.at(-1).date==='2026-01-02', 'pad short dates');
      S.listMonth='2026-01'; S.listFilter='收入'; S.listAcc='old'; S.listQ='old';
      document.querySelector('#recentWrap [data-goto]').click();
      check(document.querySelector('#l-list [data-day]')?.dataset.day==='2026-12-22', 'latest day');
      check(document.querySelectorAll('#l-list [data-day="2026-12-17"] .tx').length===8,'group formats');
      go('home');
      await DB.editLedger(tx=>{tx.clear()});
      await reload();
      await DB.editLedger((tx, q) => {
        tx.put(row('abort'));
        q.put({bad: () => {}});
      }).then(() => { throw Error('expected rollback'); }, () => {});
      check(!await DB.get('tx','abort'), 'atomic rollback');
      await localSaveTx(row('a'));
      await localSaveTx(row('b'));
      S.conn = {url:'mock', token:'old'};
      await persist('conn');
      const calls = [];
      let results = [{ok:true},{ok:false,error:'rejected'}];
      api = async (action, payload, timeout, conn) => {
        if (action === 'pull' && conn?.url === 'new') return {sheetUrl:'different'};
        calls.push(action);
        if (action === 'push') return {results};
        if (action === 'pull') return {sheetUrl:'original',transactions:[row('a'),row('b')],accounts:[],categories:[],stores:[]};
      };
      await sync();
      check(calls.join() === 'push' && S.ops.length === 1 && S.ops[0].tx.id === 'b', 'partial push');
      check((await DB.all('tx')).length === 2, 'local rows preserved');
      results = [];
      await sync();
      check(S.ops.length === 1 && !calls.includes('pull'), 'missing acknowledgements');
      S.meta.sheetUrl = 'original';
      $('#c-url').value = 'new';
      $('#c-token').value = 'new';
      await testConn();
      check(S.conn.url === 'mock' && (await DB.get('kv','conn')).url === 'mock', 'connection guard');
      results = [{ok:true}];
      $('#c-url').value = 'mock';
      await testConn();
      check(S.conn.token === 'new' && (await DB.get('kv','conn')).token === 'new', 'token rotation');
      check(!S.syncErr && !S.ops.length && S.txs.length === 2, 'retry: ' + S.syncErr);
      await localSaveTx(row('c'));
      await localDeleteTx('c');
      check(!S.ops.length && !await DB.get('tx','c'), 'cancel new entry');
    }""")
    context.set_offline(True)
    assert page.evaluate("""async bytes => {
      const rows = await pdfTextRows(new Blob([new Uint8Array(bytes)]));
      return rows.length;
    }""", list(pdf)) > 0
    browser.close()
server.shutdown()
print('PASS')
