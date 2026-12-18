// AI Haber service worker: offline fallback, cached pages you visited, fast static assets.
const VERSION = 'v37';
const STATIC = `static-${VERSION}`;
const PAGES = `pages-${VERSION}`;
const IMAGES = `images-${VERSION}`;
const PRECACHE = ['/offline', '/styles.css?v=32', '/app.js?v=29', '/prefs.js?v=4', '/favicon.svg', '/manifest.webmanifest', '/icons/icon-192.png'];
const MAX_PAGES = 40;
const MAX_IMAGES = 80;
const SLOW_MS = 2500;

// cache: 'reload' skips the browser's HTTP cache, so a new version never precaches an old file.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(STATIC).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keep = new Set([STATIC, PAGES, IMAGES]);
    for (const k of await caches.keys()) if (!keep.has(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Never keep a static file the server sent with the wrong type (a stylesheet sent as a
// download breaks every page until the cache is cleared).
const TYPES = { css: 'text/css', js: 'javascript', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'json' };
function goodType(path, res) {
  const want = TYPES[path.split('.').pop()];
  return !want || (res.headers.get('content-type') || '').includes(want);
}

async function trim(name, max) {
  const c = await caches.open(name);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/cdn-cgi/')) return;

  // Pages: network first, then the copy saved on a previous visit, then the offline page.
  // On a slow network (cold start of the installed app on a weak signal) a saved copy is shown
  // after SLOW_MS; the network answer still refreshes the cache for next time.
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const saved = () => caches.match(req, { ignoreSearch: true });
      const net = fetch(req).then(async (res) => {
        if (res.ok) {
          const c = await caches.open(PAGES);
          await c.put(req, res.clone());
          trim(PAGES, MAX_PAGES);
        }
        return res;
      });
      e.waitUntil(net.catch(() => null));
      const slow = new Promise((r) => setTimeout(r, SLOW_MS)).then(saved);
      try {
        const first = await Promise.race([net, slow.then((hit) => hit || net)]);
        return first;
      } catch {
        return (await saved()) || (await caches.match('/offline'));
      }
    })());
    return;
  }

  // Covers and figures: serve from cache, refresh in the background.
  if (url.pathname.startsWith('/cover/') || url.pathname.startsWith('/logo/') || url.pathname.startsWith('/media/') || url.pathname.startsWith('/icons/')) {
    e.respondWith((async () => {
      const c = await caches.open(IMAGES);
      const hit = await c.match(req);
      const net = fetch(req).then((res) => { if (res.ok) { c.put(req, res.clone()); trim(IMAGES, MAX_IMAGES); } return res; }).catch(() => null);
      return hit || (await net) || new Response('', { status: 504 });
    })());
    return;
  }

  // Styles, scripts and other static files: cache first.
  if (PRECACHE.includes(url.pathname + url.search) || /\.(css|js|svg|png|webmanifest)$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && goodType(url.pathname, res)) caches.open(STATIC).then((c) => c.put(req, res.clone()));
      return res;
    })));
  }
});

// Web push (Firebase Cloud Messaging, data-only messages from src/push.js): show the notification
// ourselves and open the story on tap.
self.addEventListener('push', (e) => {
  let d = {};
  try { const j = e.data ? e.data.json() : {}; d = j.data || j.notification || j; } catch (_) { d = { title: e.data ? e.data.text() : '' }; }
  const title = d.title || 'AI Haber';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '', tag: d.tag || undefined, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png',
    data: { url: d.url || '/' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  let url = '/';
  try { const u = new URL(e.notification.data && e.notification.data.url || '/', self.location.origin); if (u.origin === self.location.origin) url = u.href; } catch (_) { /* stay on home */ }
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) { if ('focus' in w) { await w.navigate(url).catch(() => {}); return w.focus(); } }
    return self.clients.openWindow(url);
  })());
});
