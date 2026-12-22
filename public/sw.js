// AI Haber service worker: offline fallback, cached pages you visited, fast static assets.
const VERSION = 'v48';
const STATIC = `static-${VERSION}`;
const PAGES = `pages-${VERSION}`;
const IMAGES = `images-${VERSION}`;
const PRECACHE = ['/offline', '/styles.css?v=41', '/app.js?v=35', '/prefs.js?v=5', '/favicon.svg', '/manifest.webmanifest', '/icons/icon-192.png'];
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

// Notification inbox, kept only on this device (IndexedDB 'ai-inbox', store 'items', key = tag).
// public/app.js reads the same store for the inbox page and the unread count. Same small helper in both files.
const INBOX_MAX = 60;
const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open('ai-inbox', 1);
  r.onupgradeneeded = () => { const st = r.result.createObjectStore('items', { keyPath: 'tag' }); st.createIndex('ts', 'ts'); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const inboxDo = async (fn) => {
  const db = await idb();
  try {
    return await new Promise((res, rej) => { const tx = db.transaction('items', 'readwrite'); const out = fn(tx.objectStore('items')); tx.oncomplete = () => res(out); tx.onerror = () => rej(tx.error); });
  } finally { db.close(); }
};
const inboxAll = () => inboxDo((st) => { const box = []; st.index('ts').openCursor(null, 'prev').onsuccess = (e) => { const c = e.target.result; if (c) { box.push(c.value); c.continue(); } }; return box; });
async function inboxBadge() {
  const n = (await inboxAll()).filter((x) => !x.read).length;
  try { if (self.navigator.setAppBadge) { if (n) await self.navigator.setAppBadge(n); else await self.navigator.clearAppBadge(); } } catch (_) { /* not supported */ }
  for (const w of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) w.postMessage({ type: 'inbox' });
}
async function inboxSave(d) {
  const item = { tag: String(d.tag || `n-${Date.now()}`).slice(0, 120), kind: String(d.kind || 'news').slice(0, 20), title: String(d.title || '').slice(0, 200), body: String(d.body || '').slice(0, 400), url: String(d.url || '/').slice(0, 400), ts: Date.parse(d.ts) || Date.now(), read: false };
  await inboxDo((st) => { st.get(item.tag).onsuccess = (e) => { const old = e.target.result; if (old && old.read) item.read = true; st.put(item); }; });
  const all = await inboxAll();
  if (all.length > INBOX_MAX) await inboxDo((st) => { for (const x of all.slice(INBOX_MAX)) st.delete(x.tag); });
}
async function inboxRead(tag) {
  if (!tag) return;
  await inboxDo((st) => { st.get(tag).onsuccess = (e) => { const x = e.target.result; if (x && !x.read) { x.read = true; st.put(x); } }; });
}

// Web push (Firebase Cloud Messaging, data-only messages from src/push.js): save it in the inbox first
// (so it is there even if the notification is never opened), then show it and update the app badge.
self.addEventListener('push', (e) => {
  let d = {};
  try { const j = e.data ? e.data.json() : {}; d = j.data || j.notification || j; } catch (_) { d = { title: e.data ? e.data.text() : '' }; }
  const title = d.title || 'AI Haber';
  e.waitUntil((async () => {
    try { await inboxSave(d); } catch (_) { /* storage full or blocked: still show it */ }
    await self.registration.showNotification(title, {
      body: d.body || '', tag: d.tag || undefined, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png',
      data: { url: d.url || '/', tag: d.tag || '' },
    });
    try { await inboxBadge(); } catch (_) { /* ignore */ }
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  let url = '/';
  try { const u = new URL(e.notification.data && e.notification.data.url || '/', self.location.origin); if (u.origin === self.location.origin) url = u.href; } catch (_) { /* stay on home */ }
  const tag = e.notification.data && e.notification.data.tag;
  e.waitUntil((async () => {
    try { await inboxRead(tag); await inboxBadge(); } catch (_) { /* ignore */ }
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) { if ('focus' in w) { await w.navigate(url).catch(() => {}); return w.focus(); } }
    return self.clients.openWindow(url);
  })());
});
