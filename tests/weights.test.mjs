import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWorkout, completeSetIn, fillWeights, addWorkingSet, progressCounts, toPayload, newSet } from '../lib/client/workoutState.js';
import { lockSnapshot, applyLockChanges } from '../lib/client/lockscreen.js';

const ex = (id, extra = {}) => ({ _id: id, name: id, primary: 'chest', equipment: 'barbell', loadType: 'weighted', category: 'compound', ...extra });
const done = (...weights) => ({ last: { sets: weights.map((w) => ({ isWarmup: false, stages: [].concat(w).map((weightKg) => ({ weightKg, reps: 10 })) })) } });
function start(prefill, { sets = 3, exercise = ex('bench'), technique, units = 'kg' } = {}) {
  const blocks = [{ sets, repMin: 8, repMax: 12, restSec: 90, technique, slots: [{ selected: 0, options: [exercise] }] }];
  return buildWorkout({ template: { _id: 't', name: 'Push', blocks }, prefill, exercises: {}, settings: { units, prefs: {} } });
}
const weights = (w) => w.entries[0].sets.map((s) => s.parts[0].stages[0].weight);
const tick = (w, i, prefill, { weight, reps = '10' } = {}) => {
  const e = w.entries[0];
  if (weight !== undefined) e.sets[i].parts[0].stages[0].weight = weight;
  e.sets[i].parts[0].stages[0].reps = reps;
  return completeSetIn(w, { entryUid: e.uid, setUid: e.sets[i].uid, prefill });
};

test('each set starts with the weight used in it last time', () => {
  assert.deepEqual(weights(start({ bench: done(60, 62.5, 65) })), ['60', '62.5', '65']);
  assert.deepEqual(weights(start({ bench: done(60) })), ['60', '60', '60'], 'extra sets use the last one');
  assert.deepEqual(weights(start({})), ['', '', ''], 'nothing is made up without history');
  assert.deepEqual(weights(start({ bench: done(60) }, { units: 'lb' })), ['132.28', '132.28', '132.28']);
});

test('reps are not filled in, and bodyweight exercises do not get a zero', () => {
  const w = start({ bench: done(60) });
  assert.equal(w.entries[0].sets[0].parts[0].stages[0].reps, '');
  assert.deepEqual(weights(start({ dip: done(0) }, { exercise: ex('dip', { loadType: 'bodyweight' }) })), ['', '', '']);
});

test('a drop stage gets its own last weight', () => {
  const w = start({ bench: done(60, [60, 40]) }, { sets: 2, technique: 'dropset_last' });
  assert.deepEqual(w.entries[0].sets[1].parts[0].stages.map((s) => s.weight), ['60', '40']);
});

test('changing the weight updates the later sets that expected the same one', () => {
  const prefill = { bench: done(60, 60, 70) };
  const w = start(prefill);
  tick(w, 0, prefill, { weight: '62.5' });
  assert.deepEqual(weights(w), ['62.5', '62.5', '70']);
});

test('the first weight ever typed fills the sets after it', () => {
  const w = start({});
  tick(w, 0, {}, { weight: '40' });
  assert.deepEqual(weights(w), ['40', '40', '40']);
});

test('a weight typed by hand, or a finished set, is never overwritten', () => {
  const prefill = { bench: done(60) };
  const w = start(prefill);
  w.entries[0].sets[2].parts[0].stages[0].weight = '50';
  tick(w, 1, prefill);
  tick(w, 0, prefill, { weight: '65' });
  assert.deepEqual(weights(w), ['65', '60', '50']);
  fillWeights(w.entries[0], { bench: done(99) }, 'kg');
  assert.deepEqual(weights(w), ['65', '60', '50']);
});

test('correcting a mistyped weight corrects the sets it was passed to', () => {
  const prefill = { bench: done(60) };
  const w = start(prefill);
  tick(w, 0, prefill, { weight: '600' });
  w.entries[0].sets[0].completed = false;
  tick(w, 0, prefill, { weight: '60' });
  assert.deepEqual(weights(w), ['60', '60', '60']);
});

test('accepting a heavier target replaces the filled-in weights only', () => {
  const prefill = { bench: done(60) };
  const w = start(prefill);
  w.entries[0].sets[2].parts[0].stages[0].weight = '55';
  w.entries[0].suggestion = { status: 'accepted', display: 62.5 };
  fillWeights(w.entries[0], prefill, 'kg');
  assert.deepEqual(weights(w), ['62.5', '62.5', '55']);
});

test('an added set starts with the weight of the set before it; warm-ups stay empty', () => {
  const prefill = { bench: done(60) };
  const w = start(prefill, { sets: 1 });
  tick(w, 0, prefill, { weight: '62.5' });
  addWorkingSet(w.entries[0], prefill, 'kg');
  assert.deepEqual(weights(w), ['62.5', '62.5']);
  w.entries[0].sets.unshift(newSet(1, { warmup: true }));
  fillWeights(w.entries[0], prefill, 'kg');
  assert.deepEqual(weights(w), ['', '62.5', '62.5']);
});

test('filled-in weights are not reported as typed, and unticked sets are not saved', () => {
  const prefill = { bench: done(60) };
  const w = start(prefill);
  assert.deepEqual(progressCounts(w), { done: 0, open: 3, filledOpen: 0 });
  w.entries[0].sets[1].parts[0].stages[0].weight = '61';
  assert.equal(progressCounts(w).filledOpen, 1);
  tick(w, 0, prefill);
  const saved = toPayload(w).entries[0].sets;
  assert.deepEqual(saved.map((s) => s.parts[0].stages), [[{ weightKg: 60, reps: 10 }]]);
});

test('the lock screen shows the same weights that ticking there will save', () => {
  const prefill = { bench: done(60) };
  const w = start(prefill);
  w.entries[0].sets[0].parts[0].stages[0].weight = '62.5';
  const shown = lockSnapshot(w, prefill).exercises[0].sets;
  assert.deepEqual(shown.map((s) => s.detail), ['62.5 kg × 10', '62.5 kg × 10', '62.5 kg × 10']);
  assert.deepEqual(weights(w), ['62.5', '60', '60'], 'making the snapshot does not change the workout');
  applyLockChanges(w, shown.map((s) => ({ type: 'complete', clientId: w.clientId, entryUid: w.entries[0].uid, setUid: s.uid, at: Date.now(), rest: null })), prefill);
  assert.deepEqual(weights(w), ['62.5', '62.5', '62.5']);
});
