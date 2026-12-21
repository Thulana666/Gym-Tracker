// Notifications on this device: permission, the push registration the server sends rest
// alerts to, and the link to the service worker that draws the lock-screen workout card.
import { get, post } from './api.js';
import { loadActive, saveActive, loadCtx } from './activeWorkout.js';
import { lockSnapshot, applyLockChanges } from './lockscreen.js';

const REGISTERED = 't666:push:v1'; // "<user id> <endpoint>" once the server knows this device

export const pushSupported = () => typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
export const permissionNow = () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

/** The active service worker, or null (development, unsupported browser, first ever load). */
async function registration() {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return null;
  if (!(await navigator.serviceWorker.getRegistration())) return null;
  return navigator.serviceWorker.ready;
}

async function tellWorker(message) {
  (await registration())?.active?.postMessage(message);
}

async function askWorker(message) {
  const worker = (await registration())?.active;
  if (!worker) return null;
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const t = setTimeout(() => resolve(null), 3000); // an older worker does not answer
    port1.onmessage = (e) => {
      clearTimeout(t);
      resolve(e.data);
    };
    worker.postMessage(message, [port2]);
  });
}

// ---------- Registration ----------

const keyBytes = (b64url) => Uint8Array.from(atob(b64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const sameKey = (buffer, bytes) => !!buffer && buffer.byteLength === bytes.length && new Uint8Array(buffer).every((b, i) => b === bytes[i]);

/**
 * Makes sure the server can reach this device and returns its address (endpoint), or null
 * without permission. Cheap to call on every start; `force` repeats the whole registration.
 */
export async function ensurePush(userId, { force = false } = {}) {
  if (!userId || !pushSupported() || Notification.permission !== 'granted') return null;
  const reg = await registration();
  if (!reg) return null;
  let sub = await reg.pushManager.getSubscription();
  if (sub && !force && localStorage.getItem(REGISTERED) === `${userId} ${sub.endpoint}`) return sub.endpoint;
  const key = keyBytes((await get('/api/push')).publicKey);
  if (sub && !sameKey(sub.options.applicationServerKey, key)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = sub.toJSON();
  await post('/api/push', { endpoint, keys });
  localStorage.setItem(REGISTERED, `${userId} ${endpoint}`);
  return endpoint;
}

/** Asks for permission (call from a tap) and registers. Returns 'on', 'denied', 'dismissed' or 'unsupported'. */
export async function enableNotifications(userId) {
  if (!pushSupported()) return 'unsupported';
  const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'dismissed';
  await ensurePush(userId, { force: true });
  return 'on';
}

/** A real push from the server, sent a few seconds later so there is time to lock the phone. */
export async function sendTestPush(userId) {
  const endpoint = await ensurePush(userId, { force: true });
  if (!endpoint) throw new Error('This device could not be registered. Close the app, open it again and retry.');
  await post('/api/push/test', { endpoint });
}

/** Before signing out: stop alerts for this account on this device. */
export async function forgetPush() {
  try {
    localStorage.removeItem(REGISTERED);
    await tellWorker({ type: 'LOCK_SYNC', state: null });
    const sub = await (await registration())?.pushManager?.getSubscription();
    if (!sub) return;
    // Plain fetch: after an account is deleted this is refused, which must not redirect to /login.
    await fetch('/api/push', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
    await sub.unsubscribe();
  } catch {}
}

// ---------- Lock-screen card ----------

let scheduled = null; // end time of the rest the server is waiting on

/** Has the server wake this phone when the rest ends; null cancels. */
async function scheduleRest(userId, rest, retry = true) {
  const endsAt = rest && rest.endsAt > Date.now() ? rest.endsAt : null;
  if (endsAt === scheduled || (!endsAt && !(scheduled > Date.now()))) return;
  const endpoint = await ensurePush(userId).catch(() => null);
  if (!endpoint) return;
  scheduled = endsAt;
  try {
    const res = await fetch('/api/push/rest', {
      method: 'POST',
      keepalive: true, // the page may be frozen before this finishes
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint, endsAt, inMs: endsAt ? Math.max(0, endsAt - Date.now()) : 0 }),
    });
    if (res.ok) return;
    if (res.status === 404) localStorage.removeItem(REGISTERED); // the server dropped this device: register again
    throw new Error(String(res.status));
  } catch {
    scheduled = null;
    if (retry) setTimeout(() => scheduleRest(userId, rest, false), 2000);
  }
}

/** The app went to the background: put the workout on the lock screen. */
export function showLockCard(userId, wants) {
  if (permissionNow() !== 'granted' || (!wants.lock && !wants.alert)) return;
  const workout = loadActive();
  const state = lockSnapshot(workout, loadCtx().prefill, wants);
  tellWorker({ type: 'LOCK_SYNC', state, show: true });
  scheduleRest(userId, state?.rest);
}

/** The workout was saved or discarded. */
export function clearLockCard(userId) {
  tellWorker({ type: 'LOCK_SYNC', state: null });
  scheduleRest(userId, null);
}

export function restOverInBackground(endsAt) {
  tellWorker({ type: 'REST_OVER', endsAt });
}

let liveHandler = null;
/** The live workout screen applies lock-screen presses to its own state while it is open. */
export function onLockChanges(fn) {
  liveHandler = fn;
  return () => {
    if (liveHandler === fn) liveHandler = null;
  };
}

let draining = null;
/** Applies buttons pressed on the lock screen, and takes the card down if the app is visible. */
export function collectLockChanges() {
  // Sent on its own: a collection may already be running from before the app became visible.
  if (document.visibilityState === 'visible') tellWorker({ type: 'LOCK_HIDE' });
  draining ||= (async () => {
    const changes = await askWorker({ type: 'LOCK_DRAIN' });
    if (!changes?.length) return false;
    // The live screen may still be loading the workout; writing around it would be overwritten.
    for (let i = 0; i < 30 && !liveHandler && window.location.pathname === '/workout/live'; i++) await new Promise((r) => setTimeout(r, 100));
    if (liveHandler) liveHandler(changes);
    else {
      const workout = loadActive();
      if (workout) {
        applyLockChanges(workout, changes, loadCtx().prefill);
        saveActive(workout);
      }
    }
    scheduled = changes[changes.length - 1].rest?.endsAt ?? scheduled; // the worker told the server already
    await askWorker({ type: 'LOCK_ACK', count: changes.length });
    return true;
  })().finally(() => {
    draining = null;
  });
  return draining;
}
