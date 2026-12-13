// Archivos propios: red primero con copia de respaldo (las actualizaciones llegan solas y sin red
// se usa lo último guardado). Las llamadas a Open Food Facts nunca se guardan.
const VERSION = 'bocado-v2';
const CORE = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'js/main.js', 'js/store.js', 'js/calc.js',
  'js/alimentos.js', 'js/off.js', 'js/scan.js', 'js/icons.js', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(e.request, cp)); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
