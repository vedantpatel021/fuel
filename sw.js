// Service worker: makes the app load instantly and work offline.
// Bump VERSION whenever any file changes so phones pick up the new release.
const VERSION = 'fuel-v1.0.0';
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/lib.js', 'js/store.js', 'js/api.js', 'js/ui.js', 'js/charts.js', 'js/foods-db.js',
  'js/views/diary.js', 'js/views/add.js', 'js/views/food.js', 'js/views/scanner.js',
  'js/views/progress.js', 'js/views/weight.js', 'js/views/more.js', 'js/views/onboarding.js',
  'vendor/preact.js', 'vendor/barcode-ponyfill.js', 'vendor/zxing_reader.wasm',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(ASSETS.map(async url => {
      const res = await fetch(new Request(url, { cache: 'reload' }));
      if (!res.ok) throw new Error('precache failed: ' + url);
      await cache.put(url, res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== VERSION) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // food API calls and product images go straight to the network
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
      throw err;
    }
  })());
});
