// 離線快取：App 本體快取在手機上，沒有網路也能開啟
const VERSION = 'kakeibo-v4.19.0';
const SHELL = ['./pdf.min.mjs', './pdf.worker.min.mjs', './', './index.html', './css/app.css', './js/core.js', './js/home-list.js', './js/entry.js', './js/ledger.js', './js/features.js', './js/settings.js', './js/assets.js', './js/budget.js', './js/finder.js', './js/manage.js', './js/boot.js', './js/ja.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './car.jpg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('kakeibo-v') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Google 字型：第一次載入後存起來，離線時標題字型不會跑掉
  if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') {
    e.respondWith(caches.open('kakeibo-fonts').then(async cache => {
      const hit = await cache.match(req);
      const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') cache.put(req, res.clone()); return res; }).catch(() => null);
      return hit || (await net) || Response.error();
    }));
    return;
  }
  if (url.origin !== location.origin) return; // API、匯率不快取
  // 先回快取（秒開、離線可用），背景更新
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
    return hit || (await net) || (req.mode === 'navigate' ? cache.match('./index.html') : Response.error());
  }));
});
