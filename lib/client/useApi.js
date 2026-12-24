'use client';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { get } from './api.js';

// Small stale-while-revalidate cache. Responses are also kept in localStorage so the last
// good data shows instantly and remains visible offline.
const mem = new Map();
const subs = new Map();
const PREFIX = 't666:cache:';

function readStored(key) {
  if (mem.has(key)) return mem.get(key);
  try {
    const raw = localStorage.getItem(PREFIX + key);
    // An empty object is what a cut-off answer used to be stored as; it is never real data.
    if (raw && raw !== '{}') {
      const v = JSON.parse(raw);
      mem.set(key, v);
      return v;
    }
  } catch {}
  return undefined;
}

function store(key, data) {
  mem.set(key, data);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(data));
  } catch {
    // quota exceeded: drop old cache entries
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .slice(0, 20)
      .forEach((k) => localStorage.removeItem(k));
  }
  (subs.get(key) || []).forEach((fn) => fn());
}

/** Last stored response for a URL (memory or localStorage), for offline fallbacks. */
export function getCached(key) {
  return readStored(key);
}

export function setCache(key, updater) {
  const cur = readStored(key);
  store(key, typeof updater === 'function' ? updater(cur) : updater);
}

/** Forces every mounted useApi whose key starts with `prefix` to refetch. */
export function invalidate(prefix) {
  for (const key of subs.keys()) if (key.startsWith(prefix)) (subs.get(key) || []).forEach((fn) => fn('reload'));
}

export function clearApiCache() {
  mem.clear();
  Object.keys(localStorage)
    .filter((k) => k.startsWith(PREFIX))
    .forEach((k) => localStorage.removeItem(k));
}

const noopSubscribe = () => () => {};

export function useApi(url, { skip = false } = {}) {
  const [error, setError] = useState(null);
  const [version, setVersion] = useState(0);
  // `settled` records which request (url + version) last finished, so loading is derived, not set.
  const [settled, setSettled] = useState(null);
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);

  const subscribe = useCallback(
    (cb) => {
      if (!url) return () => {};
      const fn = (kind) => (kind === 'reload' ? setVersion((v) => v + 1) : cb());
      const list = subs.get(url) || [];
      list.push(fn);
      subs.set(url, list);
      return () => subs.set(url, (subs.get(url) || []).filter((f) => f !== fn));
    },
    [url]
  );
  const data = useSyncExternalStore(
    subscribe,
    () => (url && hydrated ? readStored(url) : undefined),
    () => undefined
  );

  const requestKey = `${url}#${version}`;
  useEffect(() => {
    if (!url || skip) return;
    const ctrl = new AbortController();
    get(url, { signal: ctrl.signal })
      .then((d) => {
        store(url, d);
        setError(null);
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setError(e);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setSettled(`${url}#${version}`);
      });
    return () => ctrl.abort();
  }, [url, skip, version]);

  const pending = !!url && !skip && settled !== requestKey;
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const mutate = useCallback((updater) => setCache(url, updater), [url]);

  return { data, error: pending && error?.name === 'AbortError' ? null : error, loading: pending && data === undefined, refreshing: pending, reload, mutate };
}
