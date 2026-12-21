// Which account the data stored on this device belongs to. If a different account signs in
// (shared device, or the previous session was revoked remotely), the previous account's
// queued changes, unfinished workout and cached data are removed so they can never be
// replayed into, or shown in, the new account. The same account signing back in keeps them.
import { clearApiCache } from './useApi.js';

const OWNER = 't666:owner';
const PERSONAL = ['t666:outbox:v1', 't666:active-workout:v1', 't666:active-workout-ctx:v1', 't666:last-summary:v1', 't666:prefill-warmed', 't666:push:v1'];

export function deviceOwner() {
  try {
    return localStorage.getItem(OWNER);
  } catch {
    return null;
  }
}

/** Records the signed-in account; wipes another account's local data first. */
export function claimDevice(userId) {
  if (!userId) return;
  try {
    const prev = localStorage.getItem(OWNER);
    if (prev && prev !== String(userId)) {
      PERSONAL.forEach((k) => localStorage.removeItem(k));
      clearApiCache();
      navigator.serviceWorker?.controller?.postMessage({ type: 'LOCK_SYNC', state: null });
    }
    localStorage.setItem(OWNER, String(userId));
  } catch {}
}

export function releaseDevice() {
  try {
    localStorage.removeItem(OWNER);
  } catch {}
}
