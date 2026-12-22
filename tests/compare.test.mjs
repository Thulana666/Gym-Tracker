import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareStats, statsOfSets } from '../lib/calc/compare.js';
import { strengthSeries } from '../lib/calc/analytics.js';
import { classify, exerciseHistories, strengthRows } from '../lib/calc/trends.js';

const EX = { exerciseId: 'a', name: 'Incline Bench Press', primary: 'chest', secondary: ['shoulders', 'triceps'], loadType: 'weighted' };
const sets = (...list) => list.map(([weightKg, reps]) => ({ stages: [{ weightKg, reps }] }));
const session = (dateKey, list, ex = EX, extra = {}) => ({ _id: dateKey, dateKey, ...extra, entries: [{ exercises: [ex], sets: sets(...list).map((s) => ({ completed: true, isWarmup: false, parts: [s] })) }] });

test('set by set: the example from the request', () => {
  const [before, now] = strengthSeries([session('2026-12-01', [[40, 10], [40, 9], [40, 8]]), session('2026-12-08', [[42.5, 10], [42.5, 9], [42.5, 8]])], 'a');
  const c = compareStats(before, now);
  assert.deepEqual(c.rows.map((r) => [r.weight, r.reps, r.dir]), [[2.5, 0, 1], [2.5, 0, 1], [2.5, 0, 1]]);
  assert.deepEqual(c.metrics.topWeight, { before: 40, now: 42.5, diff: 2.5, pct: 6.3 });
  assert.equal(c.metrics.reps.diff, 0);
  assert.deepEqual([c.metrics.volume.before, c.metrics.volume.now], [1080, 1148]);
  assert.equal(c.metrics.e1rm.diff, 3.4);
  assert.equal(c.sameSets, true);
});

test('lighter weight, extra sets and a missing side are reported honestly', () => {
  const c = compareStats(statsOfSets(sets([40, 10], [40, 8])), statsOfSets(sets([37.5, 12], [40, 8], [40, 7])));
  assert.deepEqual(c.rows.map((r) => r.dir), [-1, 0, 0]);
  assert.equal(c.rows[2].before, null);
  assert.equal(c.sameSets, false);
  assert.deepEqual(compareStats(null, statsOfSets(sets([40, 8]))).metrics, {});
  assert.deepEqual(compareStats(null, null).rows, []);
});

test('bodyweight work has no percentage of zero kilograms', () => {
  const c = compareStats(statsOfSets(sets([0, 8]), 'bodyweight'), statsOfSets(sets([0, 10]), 'bodyweight'));
  assert.equal(c.metrics.topWeight.pct, null);
  assert.equal(c.metrics.reps.pct, 25);
  assert.equal(c.metrics.e1rm, null);
});

const history = (list, ex) => exerciseHistories(list.map((s, i) => session(`2026-12-0${i + 1}`, s, ex)))[0];

test('trend status', () => {
  assert.equal(classify(history([[[40, 8]], [[40, 10]]])).status, 'new');
  assert.equal(classify(history([[[40, 8]], [[40, 9]], [[40, 10]], [[42.5, 9]]])).status, 'improving');
  assert.equal(classify(history([[[40, 10]], [[40, 10]], [[40, 10]], [[40, 10]]])).status, 'steady');
  assert.equal(classify(history([[[40, 12]], [[40, 10]], [[40, 9]], [[40, 8]]])).status, 'declining');
});

test('fewer reps after adding weight is not a decline', () => {
  const t = classify(history([[[40, 12]], [[40, 12]], [[42.5, 8]], [[42.5, 8]]]));
  assert.notEqual(t.status, 'declining');
  assert.equal(t.fellTwice, false);
});

test('bodyweight trend uses reps; added weight without a known bodyweight is left out', () => {
  const PULL = { ...EX, exerciseId: 'p', name: 'Pull-up', loadType: 'bodyweight' };
  assert.equal(classify(history([[[0, 6]], [[0, 8]], [[0, 9]]], PULL)).status, 'improving');
  assert.equal(classify(history([[[0, 6]], [[5, 6]], [[10, 6]]], PULL)).status, 'new');
});

test('estimated 1RM rows run from the first to the latest session', () => {
  const [row] = strengthRows([history([[[40, 10]], [[50, 20]], [[45, 10]]])]);
  assert.deepEqual([row.points.length, row.from.value, row.to.value, row.diff], [2, 53.3, 60, 6.7]);
});
