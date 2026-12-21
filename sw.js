/* =========================================================================
 *  联东内战 · Service Worker（只服务「浏览器 / PWA」路线，Capacitor 原生壳不会注册它）
 *  策略：同源 GET 一律「缓存优先 + 后台回填」，断网也能开局。
 *  发布了新版 HTML 之后，把 VERSION 改一下（例如 v15r2-2），旧缓存会被自动清掉。
 * ========================================================================= */
const VERSION = 'v15r2-1';
const CACHE = 'liandong-' + VERSION;
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(CORE).catch(() => { /* 某个资源 404 不影响安装 */ }))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });

    /* 后台回填（失败不抛） */
    const net = fetch(req).then((res) => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => null);

    if (hit) return hit;
    const fresh = await net;
    if (fresh) return fresh;
    const fallback = await cache.match('./index.html');
    return fallback || Response.error();
  })());
});
