// Jaringan dulu supaya versi baru langsung dipakai; salinan tersimpan dipakai saat tanpa internet.
const CACHE = 'mixgrid';
addEventListener('install', (e) => { skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', 'icon-192.png', 'manifest.webmanifest']))); });
addEventListener('activate', (e) => e.waitUntil(clients.claim()));
addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(registration.scope)) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
