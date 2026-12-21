// Offline outbox: failed mutations are stored in localStorage and replayed in order.
// Every create carries a clientId, so the server ignores duplicates on replay.
const KEY = 't666:outbox:v1';
const listeners = new Set();
let flushing = null;

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
}
function write(items) {
  localStorage.setItem(KEY, JSON.stringify(items));
  listeners.forEach((fn) => fn(items));
}

export function outboxItems() {
  if (typeof window === 'undefined') return [];
  return read();
}

export function subscribeOutbox(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function enqueue(item) {
  const items = read();
  items.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, attempts: 0, createdAt: new Date().toISOString(), ...item });
  write(items);
}

export function dropFromOutbox(id) {
  write(read().filter((i) => i.id !== id));
}

/** Replays queued requests. Network errors stop the run; 4xx responses are dropped as failed. */
export function flushOutbox() {
  if (flushing) return flushing;
  flushing = (async () => {
    const results = { sent: 0, failed: [] };
    let items = read();
    for (const item of items) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) break;
      try {
        const res = await fetch(item.url, {
          method: item.method,
          headers: { 'Content-Type': 'application/json', 'x-today': item.today || '' },
          body: item.body ? JSON.stringify(item.body) : undefined,
          credentials: 'same-origin',
        });
        if (res.status >= 500 || res.status === 401) {
          items = read().map((i) => (i.id === item.id ? { ...i, attempts: i.attempts + 1, lastError: `HTTP ${res.status}` } : i));
          write(items);
          break;
        }
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          results.failed.push({ ...item, error: err.error || `HTTP ${res.status}` });
        } else results.sent += 1;
        write(read().filter((i) => i.id !== item.id));
      } catch {
        break; // still offline
      }
    }
    return results;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}
