// Install prompt and service-worker update state, shared through a tiny external store.
let state = { canInstall: false, installed: false, updateReady: false };
let deferred = null;
let waiting = null;
const listeners = new Set();
const set = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};

export const subscribePwa = (fn) => (listeners.add(fn), () => listeners.delete(fn));
export const pwaState = () => state;
const SERVER = { canInstall: false, installed: false, updateReady: false };
export const pwaServerState = () => SERVER;

export function isStandalone() {
  return typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);
}
export function isIos() {
  return typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);
}

/** Called once from Providers. */
export function initPwa({ onUpdate } = {}) {
  set({ installed: isStandalone() });
  const onPrompt = (e) => {
    e.preventDefault();
    deferred = e;
    set({ canInstall: true });
  };
  const onInstalled = () => {
    deferred = null;
    set({ canInstall: false, installed: true });
  };
  window.addEventListener('beforeinstallprompt', onPrompt);
  window.addEventListener('appinstalled', onInstalled);

  if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        const markWaiting = (w) => {
          if (!w || !navigator.serviceWorker.controller) return;
          waiting = w;
          set({ updateReady: true });
          onUpdate?.();
        };
        markWaiting(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          w?.addEventListener('statechange', () => w.state === 'installed' && markWaiting(w));
        });
      })
      .catch((e) => console.warn('Service worker registration failed', e));
  }
  return () => {
    window.removeEventListener('beforeinstallprompt', onPrompt);
    window.removeEventListener('appinstalled', onInstalled);
  };
}

export async function promptInstall() {
  if (!deferred) return 'unavailable';
  deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  set({ canInstall: false });
  return outcome;
}

/** Activates a waiting service worker, then reloads once it has taken over. */
export function applyUpdate() {
  if (!waiting) return window.location.reload();
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
  waiting.postMessage('SKIP_WAITING');
}

/** Drops cached app pages (used on sign-out). */
export function clearCachedPages() {
  navigator.serviceWorker?.controller?.postMessage('CLEAR_PAGES');
}
