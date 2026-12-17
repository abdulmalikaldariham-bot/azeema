// عامل الخدمة: تخزين مسبق لجميع ملفات التطبيق ليعمل دون اتصال بعد التحميل الأول.
const VERSION = 'azeema-v1.0.0';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/core.js', './js/logic.js', './js/db.js', './js/quotes.js', './js/insights.js',
  './js/ui.js', './js/charts.js', './js/views.js', './js/stats-view.js', './js/settings-view.js', './js/csv.js',
  './assets/icons/icon.svg', './assets/icons/logo-mark.svg', './assets/icons/icon-192.png', './assets/icons/icon-512.png',
  './assets/icons/maskable-192.png', './assets/icons/maskable-512.png', './assets/icons/apple-touch-icon.png', './assets/icons/favicon-32.png',
  './assets/fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2', './assets/fonts/ibm-plex-sans-arabic-arabic-500-normal.woff2',
  './assets/fonts/ibm-plex-sans-arabic-arabic-700-normal.woff2', './assets/fonts/ibm-plex-sans-arabic-latin-400-normal.woff2',
  './assets/fonts/ibm-plex-sans-arabic-latin-500-normal.woff2', './assets/fonts/ibm-plex-sans-arabic-latin-700-normal.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('azeema-') && k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // الصفحة: من الذاكرة أولًا لضمان الفتح الفوري دون اتصال
    e.respondWith(caches.match('./index.html').then((r) => r || fetch(req)));
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => cached || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });
