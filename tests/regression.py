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
    pdf = page.pdf()
    page.evaluate("""async () => {
      const check = (ok, reason) => { if (!ok) throw Error(reason); };
      const row = id => ({id, date:'2026-01-01', type:'支出', original:1, jpy:1});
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
