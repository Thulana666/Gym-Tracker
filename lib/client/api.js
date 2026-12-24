import { todayKey } from '../dates.js';
import { enqueue, flushOutbox } from './outbox.js';

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

function isNetworkError(err) {
  return err instanceof TypeError || err?.name === 'TypeError';
}

/**
 * JSON fetch wrapper.
 *  - sends the athlete's local date as x-today
 *  - 401 → redirect to login
 *  - { offline: true } queues the mutation when the network is down and resolves { queued: true }
 */
export async function api(url, { method = 'GET', body, offline = false, signal } = {}) {
  const today = todayKey();
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  let res;
  try {
    res = await fetch(url, {
      method,
      signal,
      credentials: 'same-origin',
      headers: { 'x-today': today, ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
  } catch (err) {
    if (offline && method !== 'GET' && isNetworkError(err)) {
      enqueue({ url, method, body, today });
      return { queued: true };
    }
    if (err?.name === 'AbortError') throw err;
    throw new ApiError('You appear to be offline.', 0);
  }
  if (offline && method !== 'GET' && res.status >= 502 && res.status <= 504) {
    enqueue({ url, method, body, today });
    return { queued: true };
  }
  if (res.status === 401 && typeof window !== 'undefined' && !url.startsWith('/api/auth/')) {
    const next = window.location.pathname + window.location.search;
    window.location.href = `/login?next=${encodeURIComponent(next)}`;
    throw new ApiError('Please sign in.', 401);
  }
  const type = res.headers.get('content-type') || '';
  const data = type.includes('application/json')
    ? await res.json().catch((err) => {
        // The signal dropped, or the page moved on, halfway through the answer. Passing that on as
        // an empty object would replace the stored copy with nothing.
        if (method === 'GET' && res.ok) throw err?.name === 'AbortError' ? err : new ApiError('You appear to be offline.', 0);
        return {};
      })
    : await res.text();
  if (!res.ok) throw new ApiError(data?.error || `Request failed (${res.status})`, res.status, data);
  if (method !== 'GET') flushOutbox();
  return data;
}

export const get = (url, opts) => api(url, { ...opts, method: 'GET' });
export const post = (url, body, opts) => api(url, { ...opts, method: 'POST', body });
export const put = (url, body, opts) => api(url, { ...opts, method: 'PUT', body });
export const del = (url, opts) => api(url, { ...opts, method: 'DELETE' });
