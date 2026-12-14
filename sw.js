/* Faz o sistema abrir mesmo sem internet */
const CACHE = 'point-gestao-v4';
const ARQS = ['./', './index.html', './styles.css', './manifest.json', './icon.svg', './js/core.js', './js/balanca.js', './js/vendas.js', './js/estoque.js', './js/gestao.js', './js/nuvem.js', './js/main.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQS))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
/* rede primeiro (pega a versão nova), cache se estiver sem internet */
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
