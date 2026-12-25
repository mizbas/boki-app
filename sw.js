// オフライン用。まず通信し、つながらないときだけ保存済みを使う。
const C = 'boki-16', F = ['./','index.html','app.css','app.js','engine.js','data/accounts.js','data/journal.js','data/lessons.js','data/closing.js','data/books.js','manifest.webmanifest','icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('boki-') && x !== C).map(x => caches.delete(x))))));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r.ok ? r : caches.match(e.request, { ignoreSearch: true }).then(x => x || r); }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
