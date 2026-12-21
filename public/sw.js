/* 666 Fitness service worker.
 * - App pages: network first, falling back to the last cached copy, then /offline.
 * - Hashed build assets (/_next/static): cache first; they never change.
 * - /api/* is never cached here. The app keeps its own offline copy of data in
 *   localStorage and queues changes in an outbox, so private data is not stored in
 *   shared HTTP caches and photos always re-check authentication.
 */
const VERSION = 'v2';
const SHELL = `t666-shell-${VERSION}`;
const STATIC = `t666-static-${VERSION}`;
const PRECACHE = ['/offline', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/favicon-32.png', '/icons/mark-96.webp'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL, STATIC]);
      for (const key of await caches.keys()) if (key.startsWith('t666-') && !keep.has(key)) await caches.delete(key);
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'CLEAR_PAGES') event.waitUntil(caches.delete(SHELL).then(() => caches.open(SHELL)).then((c) => c.addAll(PRECACHE)));
});

async function pageRequest(request) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(request);
    // Only keep successful, same-origin, non-redirected pages (not the login redirect).
    if (res.ok && !res.redirected && res.type === 'basic') cache.put(request, res.clone());
    return res;
  } catch {
    return (await cache.match(request, { ignoreSearch: true })) || (await cache.match('/offline')) || Response.error();
  }
}

async function staticAsset(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') return event.respondWith(pageRequest(request));
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) return event.respondWith(staticAsset(request));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = all.find((c) => new URL(c.url).pathname.startsWith('/workout')) || all[0];
      if (open) return open.focus();
      return self.clients.openWindow('/workout/live');
    })()
  );
});
