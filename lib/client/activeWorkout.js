// The in-progress workout lives in localStorage and is rewritten on every change,
// so a reload, crash or closed tab never loses a logged set.
const KEY = 't666:active-workout:v1';
const SUMMARY_KEY = 't666:last-summary:v1';
// Reference data for the active workout (previous sets, exercise details). Written once at
// start and when exercises are added, kept apart so the per-keystroke save stays small.
const CTX_KEY = 't666:active-workout-ctx:v1';
const listeners = new Set();

export function loadActive() {
  if (typeof window === 'undefined') return null;
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}
export function saveActive(state) {
  localStorage.setItem(KEY, JSON.stringify({ ...state, updatedAt: Date.now() }));
  listeners.forEach((fn) => fn(state));
}
export function loadCtx() {
  try {
    return JSON.parse(localStorage.getItem(CTX_KEY) || 'null') || { prefill: {}, exercises: {} };
  } catch {
    return { prefill: {}, exercises: {} };
  }
}
export function saveCtx(ctx) {
  try {
    localStorage.setItem(CTX_KEY, JSON.stringify(ctx));
  } catch {
    // Reference data is optional; the workout itself is what must survive.
  }
}
export function clearActive() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(CTX_KEY);
  listeners.forEach((fn) => fn(null));
}
export function subscribeActive(fn) {
  listeners.add(fn);
  const onStorage = (e) => e.key === KEY && fn(loadActive());
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', onStorage);
  };
}
export function saveSummary(summary) {
  localStorage.setItem(SUMMARY_KEY, JSON.stringify(summary));
}
export function loadSummary() {
  try {
    return JSON.parse(localStorage.getItem(SUMMARY_KEY) || 'null');
  } catch {
    return null;
  }
}
