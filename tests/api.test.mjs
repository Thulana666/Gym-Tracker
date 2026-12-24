import test from 'node:test';
import assert from 'node:assert/strict';
import { api, ApiError } from '../lib/client/api.js';

/** A 200 answer that breaks off partway through its body. */
function cutOff(error) {
  const body = new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode('{"profile":{"na'));
      c.error(error);
    },
  });
  return async () => new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } });
}

async function withFetch(fetch, run) {
  const real = globalThis.fetch;
  globalThis.fetch = fetch;
  try {
    return await run();
  } finally {
    globalThis.fetch = real;
  }
}

test('a read that breaks off halfway fails as offline, so it is never stored as data', () =>
  withFetch(cutOff(new TypeError('network error')), () => assert.rejects(api('/api/dashboard'), (e) => e instanceof ApiError && e.status === 0)));

test('leaving the page halfway through a read stays an abort', () =>
  withFetch(cutOff(new DOMException('aborted', 'AbortError')), () => assert.rejects(api('/api/dashboard'), { name: 'AbortError' })));

test('a complete answer is returned as it came', () =>
  withFetch(async () => Response.json({ ok: 1 }), async () => assert.deepEqual(await api('/api/dashboard'), { ok: 1 })));
