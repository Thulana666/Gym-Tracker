/* 666 Fitness service worker.
 * - App pages: network first, falling back to the last cached copy, then /offline.
 * - Hashed build assets (/_next/static): cache first; they never change.
 * - /api/* is never cached here. The app keeps its own offline copy of data in
 *   localStorage and queues changes in an outbox, so private data is not stored in
 *   shared HTTP caches and photos always re-check authentication.
 * - Notifications: rest alerts pushed by the server, and the lock-screen workout card, whose
 *   buttons keep working while the app itself is frozen or closed.
 */
/* global LockCard */
importScripts('/sw-lock.js');

const VERSION = 'v3';
const SHELL = `t666-shell-${VERSION}`;
const STATIC = `t666-static-${VERSION}`;
const PRECACHE = ['/offline', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/favicon-32.png', '/icons/mark-96.webp', '/icons/badge-96.png'];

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
  const run = LOCK_MESSAGES[event.data?.type];
  if (run) event.waitUntil(exclusive(() => run(event.data)).then((r) => event.ports[0]?.postMessage(r ?? null)));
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

// ---------- Workout card and rest alerts ----------

const TAG = 't666-workout';
const ICON = '/icons/icon-192.png';
const BADGE = '/icons/badge-96.png'; // Android draws only its shape, so it is plain white

// Two IndexedDB records: `state` is the last snapshot (see sw-lock.js); `queue` holds button
// presses the app has not applied to the workout yet.
let opening;
const db = () =>
  (opening ||= new Promise((resolve, reject) => {
    const req = indexedDB.open('t666-lock', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      opening = null;
      reject(req.error);
    };
  }));
async function kv(mode, fn) {
  const store = (await db()).transaction('kv', mode).objectStore('kv');
  return new Promise((resolve, reject) => {
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
const read = (key) => kv('readonly', (s) => s.get(key));
const write = (key, value) => kv('readwrite', (s) => (value == null ? s.delete(key) : s.put(value, key)));

// Quick double taps arrive as overlapping events; run them one after another.
let chain = Promise.resolve();
const exclusive = (fn) => {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
};

const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });
const appVisible = async () => (await windows()).some((c) => c.visibilityState === 'visible');
const closeCards = async () => (await self.registration.getNotifications({ tag: TAG })).forEach((n) => n.close());

/** Draws the card. `alert` makes it sound and vibrate; otherwise it replaces the old one quietly. */
function draw(state, { alert = false } = {}) {
  const c = LockCard.card(state, Date.now());
  const title = alert ? `Rest over: ${c.title}` : c.title;
  return self.registration.showNotification(title, {
    body: c.body,
    tag: TAG,
    icon: ICON,
    badge: BADGE,
    actions: state.lock ? c.actions : [],
    requireInteraction: true,
    renotify: alert,
    silent: !alert,
    ...(alert && state.vibrate ? { vibrate: [180, 90, 180] } : {}),
    ...(c.at ? { timestamp: c.at } : {}),
    data: { url: '/workout/live' },
  });
}

/** Tells the server when to wake the phone, or (null) that this rest no longer matters. */
async function scheduleRest(rest) {
  try {
    const sub = await self.registration.pushManager.getSubscription();
    if (!sub) return;
    const body = { endpoint: sub.endpoint, endsAt: rest?.endsAt ?? null, inMs: rest ? Math.max(0, rest.endsAt - Date.now()) : 0 };
    await fetch('/api/push/rest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    // Offline: the card still shows when the rest ends.
  }
}

/** A rest ran out, reported by a push or by the page's own timer, whichever comes first. */
async function restOver({ endsAt, pushed = false }) {
  if (await appVisible()) return; // the app beeps and shows it itself
  const state = await read('state');
  if (!state) {
    if (pushed) await self.registration.showNotification('Rest is over', { body: 'Time for the next set.', tag: TAG, icon: ICON, badge: BADGE, vibrate: [180, 90, 180], data: { url: '/workout/live' } });
    return;
  }
  if (state.rest?.endsAt === endsAt) {
    const next = { ...state, rest: null };
    await write('state', next);
    if (state.lock || state.alert) await draw(next, { alert: state.alert });
  } else if (pushed) await draw(state); // already announced or changed; Chrome wants every push shown
}

const LOCK_MESSAGES = {
  /** The app's current workout (null: none). `show` when the app is in the background. */
  async LOCK_SYNC({ state, show }) {
    if (!state) {
      await write('state', null);
      await write('queue', null);
      return closeCards();
    }
    if ((await read('queue'))?.length) {
      // Buttons were pressed that this snapshot does not include yet: apply those first.
      for (const c of await windows()) c.postMessage({ type: 'LOCK_ACTION' });
      const known = await read('state');
      if (show && known?.lock && known.clientId === state.clientId) await draw(known);
      return;
    }
    await write('state', state);
    if (show && state.lock) await draw(state);
  },
  /** The app is open again. */
  LOCK_HIDE: () => closeCards(),
  /** Hands the button presses to the app, which confirms with LOCK_ACK once they are saved. */
  LOCK_DRAIN: async () => (await read('queue')) || [],
  async LOCK_ACK({ count }) {
    await write('queue', ((await read('queue')) || []).slice(count));
  },
  REST_OVER: ({ endsAt }) => restOver({ endsAt }),
};

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data?.json() || {};
  } catch {}
  if (data.type === 'rest-over') return event.waitUntil(exclusive(() => restOver({ endsAt: data.endsAt, pushed: true })));
  event.waitUntil(
    self.registration.showNotification('Notifications work', {
      body: 'Rest alerts will reach this phone, even when it is locked.',
      tag: 't666-test',
      icon: ICON,
      badge: BADGE,
      vibrate: [180, 90, 180],
      data: { url: '/settings' },
    })
  );
});

async function openApp(url) {
  const all = await windows();
  const open = all.find((c) => new URL(c.url).pathname === url) || all[0];
  if (!open) return self.clients.openWindow(url);
  await open.focus();
  if (new URL(open.url).pathname !== url) await open.navigate(url).catch(() => {});
}

async function pressButton(action) {
  const state = await read('state');
  if (!state) return closeCards();
  const result = LockCard.act(state, action, Date.now());
  if (!result) return draw(state);
  await write('state', result.state);
  await write('queue', [...((await read('queue')) || []), result.change]);
  await draw(result.state);
  // If the page is still awake it can apply this now; otherwise it does when it reopens.
  for (const c of await windows()) c.postMessage({ type: 'LOCK_ACTION' });
  return result;
}

self.addEventListener('notificationclick', (event) => {
  if (event.action)
    return event.waitUntil(exclusive(() => pressButton(event.action)).then((r) => r?.change && r.change.type !== 'focus' && scheduleRest(r.state.rest)));
  event.notification.close();
  event.waitUntil(openApp(event.notification.data?.url || '/workout/live'));
});
