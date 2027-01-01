/* Cache doar pentru fișiere statice cu nume unic; paginile vin mereu din rețea, cu ecran offline ca rezervă. */
const CACHE = 'h360-v2';
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/offline.html', '/icons/icon-192.png']))); self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') return e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')));
  if (u.pathname.startsWith('/_next/static/') || u.pathname.startsWith('/fonts/')) e.respondWith(caches.match(e.request).then((h) => h || fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); } return r; })));
});
self.addEventListener('push', (e) => { const d = e.data ? e.data.json() : {}; e.waitUntil(self.registration.showNotification(d.title || 'Huedin360', { body: d.body, icon: '/icons/icon-192.png', data: { url: d.url || '/' } })); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); const u = new URL(e.notification.data.url, location.origin); if (u.origin === location.origin) e.waitUntil(self.clients.openWindow(u.href)); });
