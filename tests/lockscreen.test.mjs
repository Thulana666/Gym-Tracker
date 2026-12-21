import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { buildWorkout, completeSetIn } from '../lib/client/workoutState.js';
import { lockSnapshot, applyLockChanges } from '../lib/client/lockscreen.js';
import { vapidKeys } from '../lib/vapid.js';
import { restAlertSchema, pushDeviceSchema } from '../lib/validators.js';

// The service worker's card rules, loaded the way sw.js loads them.
const sandbox = { self: {} };
vm.runInNewContext(readFileSync(new URL('../public/sw-lock.js', import.meta.url), 'utf8'), sandbox);
const { LockCard } = sandbox.self;
const plain = (v) => JSON.parse(JSON.stringify(v)); // objects from the vm have another prototype
const buttons = (state, now) => LockCard.card(state, now).actions.map((a) => a.action).join(',');

const ex = (id, name, extra = {}) => ({ _id: id, name, primary: 'chest', equipment: 'barbell', loadType: 'weighted', category: 'compound', ...extra });
const last = (weightKg, reps) => ({ last: { sets: [{ isWarmup: false, parts: [], stages: [{ weightKg, reps }] }] }, bests: { maxWeight: weightKg, hasHistory: true } });

function workout() {
  const block = (e, sets, restSec) => ({ sets, repMin: 8, repMax: 12, restSec, slots: [{ selected: 0, options: [e] }] });
  const prefill = { bench: last(60, 10), curl: {} };
  const w = buildWorkout({ template: { _id: 't1', name: 'Push', blocks: [block(ex('bench', 'Bench Press'), 2, 120), block(ex('curl', 'Curl'), 1, 60)] }, prefill, exercises: {}, settings: { units: 'kg', prefs: {} } });
  return { w, prefill };
}

test('the snapshot shows the numbers a tick would save and flags sets without any', () => {
  const { w, prefill } = workout();
  const s = lockSnapshot(w, prefill);
  assert.equal(s.exercises[0].sets[0].label, 'Set 1 of 2');
  assert.equal(s.exercises[0].sets[0].detail, '60 kg × 10');
  assert.equal(s.exercises[0].sets[0].ready, true);
  assert.equal(s.exercises[1].sets[0].ready, false);
  assert.equal(s.exercises[1].sets[0].detail, 'target 8–12');
});

test('nothing is shown for a paused, empty or forgotten workout', () => {
  const { w, prefill } = workout();
  assert.equal(lockSnapshot({ ...w, pausedAt: 1 }, prefill), null);
  assert.equal(lockSnapshot({ ...w, entries: [] }, prefill), null);
  assert.equal(lockSnapshot(null, prefill), null);
  assert.equal(lockSnapshot({ ...w, updatedAt: Date.now() - 4 * 3600000 }, prefill), null);
});

test('buttons: tick a set, extend and skip the rest, change exercise', () => {
  const { w, prefill } = workout();
  const now = Date.now();
  let s = lockSnapshot(w, prefill, {}, now);
  assert.equal(buttons(s, now), 'set-done,next-exercise');

  let r = LockCard.act(s, 'set-done', now);
  assert.equal(r.state.rest.endsAt, now + 120000);
  assert.equal(buttons(r.state, now), 'more-rest,skip-rest');
  assert.match(LockCard.card(r.state, now).body, /Next: Bench Press\nSet 2 of 2 · 60 kg × 10/);
  assert.equal(LockCard.act(r.state, 'set-done', now), null, 'a double tap does not tick two sets');

  r = LockCard.act(r.state, 'more-rest', now);
  assert.equal(r.state.rest.endsAt, now + 150000);
  s = LockCard.act(r.state, 'skip-rest', now).state;
  assert.equal(s.rest, null);

  s = LockCard.act(s, 'next-exercise', now).state;
  assert.equal(s.current, 1);
  assert.equal(buttons(s, now), 'next-exercise', 'a set without numbers cannot be ticked');
  assert.equal(LockCard.act(s, 'set-done', now), null);
  assert.equal(LockCard.act(s, 'next-exercise', now).state.current, 0, 'wraps round');
});

test('after the last set the card says so', () => {
  const { w, prefill } = workout();
  w.entries.pop();
  let s = lockSnapshot(w, prefill);
  const now = Date.now();
  s = LockCard.act(s, 'set-done', now).state;
  s = LockCard.act(s, 'skip-rest', now).state;
  assert.equal(buttons(s, now), 'set-done');
  s = LockCard.act(s, 'set-done', now).state;
  assert.equal(LockCard.card(s, now + 121000).title, 'All sets done');
});

test('replaying presses in the app gives the same workout as pressing in the app', () => {
  const { w, prefill } = workout();
  const now = Date.now();
  const direct = structuredClone(w);
  completeSetIn(direct, { entryUid: w.entries[0].uid, setUid: w.entries[0].sets[0].uid, prefill, now });

  const r = LockCard.act(lockSnapshot(w, prefill, {}, now), 'set-done', now);
  const replayed = structuredClone(w);
  const change = plain(r.change);
  applyLockChanges(replayed, [change], prefill);
  assert.deepEqual(replayed, direct);
  assert.equal(replayed.entries[0].sets[0].parts[0].stages[0].weight, '60');

  applyLockChanges(replayed, [change], prefill);
  assert.deepEqual(replayed, direct, 'applying it twice changes nothing');
  applyLockChanges(replayed, [{ ...change, clientId: 'another-workout', type: 'rest', rest: null }], prefill);
  assert.deepEqual(replayed, direct, 'presses from another workout are ignored');
});

test('completing a set without numbers reports what is missing and changes nothing', () => {
  const { w } = workout();
  const before = structuredClone(w);
  const r = completeSetIn(w, { entryUid: w.entries[1].uid, setUid: w.entries[1].sets[0].uid, prefill: {} });
  assert.match(r.error, /reps for Curl/);
  assert.deepEqual(w, before);
});

test('push keys are a stable, valid P-256 pair per secret', () => {
  const a = vapidKeys('x'.repeat(40));
  assert.deepEqual(vapidKeys('x'.repeat(40)), a);
  assert.notEqual(vapidKeys('y'.repeat(40)).publicKey, a.publicKey);
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(Buffer.from(a.privateKey, 'base64url'));
  assert.equal(ecdh.getPublicKey().toString('base64url'), a.publicKey);
  assert.throws(() => vapidKeys('short'));
});

test('the server only posts to real push services', () => {
  const ok = (endpoint) => restAlertSchema.safeParse({ endpoint, endsAt: null }).success;
  assert.ok(ok('https://fcm.googleapis.com/fcm/send/abc'));
  assert.ok(ok('https://updates.push.services.mozilla.com/wpush/v2/abc'));
  assert.ok(ok('https://web.push.apple.com/abc'));
  for (const bad of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://169.254.169.254/x', 'https://fcm.googleapis.com.evil.com/x', 'https://a@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'nope']) assert.ok(!ok(bad), bad);
  assert.ok(!pushDeviceSchema.safeParse({ endpoint: 'https://fcm.googleapis.com/x' }).success);
});
