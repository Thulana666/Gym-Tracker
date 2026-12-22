import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attention, factorMap, muscleDays, muscleOf, tally, weekWindow, weeklyTrend } from '../lib/calc/muscles.js';
import { muscleVolume } from '../lib/calc/analytics.js';
import { addDays } from '../lib/dates.js';

const BENCH = { exerciseId: 'bench', name: 'Bench Press', primary: 'chest', secondary: ['triceps', 'shoulders'], loadType: 'weighted' };
const ROW = { exerciseId: 'row', name: 'Row', primary: 'back', secondary: ['biceps'], loadType: 'weighted' };
const CURL = { exerciseId: 'curl', name: 'Curl', primary: 'biceps', secondary: [], loadType: 'weighted' };
const RUN = { exerciseId: 'run', name: 'Treadmill', primary: 'cardio', secondary: [], loadType: 'duration' };
const set = (extra = {}) => ({ completed: true, isWarmup: false, parts: [{ stages: [{ weightKg: 40, reps: 10 }] }], ...extra });
const entry = (ex, n) => ({ exercises: [ex], sets: Array.from({ length: n }, () => set()) });
const session = (dateKey, ...entries) => ({ _id: dateKey, dateKey, entries });

test('a compound set is one direct set and a share for each helping muscle', () => {
  const log = muscleDays([session('2026-12-14', entry(BENCH, 4), entry(RUN, 1))]);
  const t = tally(log, '2026-12-14', '2026-12-20');
  assert.deepEqual([muscleOf(t, 'chest').direct, muscleOf(t, 'chest').indirect], [4, 0]);
  assert.deepEqual([muscleOf(t, 'triceps').direct, muscleOf(t, 'triceps').indirect], [0, 2]);
  assert.equal(muscleOf(t, 'cardio').total, 0);
  assert.equal(t.total, 8);
  assert.equal(muscleOf(t, 'chest').share, 0.5);
});

test('warm-ups, unfinished and skipped sets are not counted', () => {
  const s = session('2026-12-14', { exercises: [BENCH], sets: [set({ isWarmup: true }), set({ completed: false }), set()] }, { ...entry(ROW, 3), skipped: true });
  const t = tally(muscleDays([s]), '2026-12-14', '2026-12-14');
  assert.equal(muscleOf(t, 'chest').direct, 1);
  assert.equal(muscleOf(t, 'back').direct, 0);
});

test('the athlete\'s factors replace the half-set default, for that exercise only', () => {
  const factors = factorMap([{ _id: 'bench', involvement: [{ muscle: 'triceps', factor: 0.75 }, { muscle: 'shoulders', factor: 0 }] }, { _id: 'row' }]);
  const sessions = [session('2026-12-14', entry(BENCH, 4), entry(ROW, 2))];
  const t = tally(muscleDays(sessions, factors), '2026-12-14', '2026-12-14');
  assert.equal(muscleOf(t, 'triceps').indirect, 3);
  assert.equal(t.muscles.shoulders, undefined);
  assert.equal(muscleOf(t, 'biceps').indirect, 1);
  // The existing chart uses the same factors, and is unchanged without any.
  assert.equal(muscleVolume(sessions, factors).triceps.indirect, 3);
  assert.equal(muscleVolume(sessions).triceps.indirect, 2);
});

test('frequency counts days with direct work, once per day', () => {
  const log = muscleDays([session('2026-12-14', entry(BENCH, 2)), session('2026-12-14', entry(BENCH, 2)), session('2026-12-17', entry(BENCH, 3)), session('2026-12-18', entry(ROW, 3))]);
  const t = tally(log, '2026-12-14', '2026-12-20');
  assert.equal(muscleOf(t, 'chest').days, 2);
  assert.deepEqual(muscleOf(t, 'chest').byDay, { '2026-12-14': 4, '2026-12-17': 3 });
  assert.equal(muscleOf(t, 'biceps').days, 0, 'indirect work is not a training day for the muscle');
});

test('direct and indirect sources are listed per exercise', () => {
  const log = muscleDays([session('2026-12-14', entry(ROW, 3), entry(CURL, 4))]);
  const moves = muscleOf(tally(log, '2026-12-14', '2026-12-14'), 'biceps').moves;
  assert.deepEqual(moves.map((m) => [m.name, m.kind, m.sets]), [['Curl', 'direct', 4], ['Row', 'indirect', 3]]);
});

test('weekly trend keeps empty weeks', () => {
  const log = muscleDays([session('2026-11-30', entry(BENCH, 3)), session('2026-12-14', entry(BENCH, 5))]);
  assert.deepEqual(weeklyTrend(log, 'chest', '2026-11-30', '2026-12-16').map((w) => [w.period, w.direct]), [['2026-11-30', 3], ['2026-12-07', 0], ['2026-12-14', 5]]);
});

test('a week in progress is compared with the same weekdays of the week before', () => {
  assert.deepEqual(weekWindow('2026-12-21', '2026-12-22'), { from: '2026-12-21', to: '2026-12-22', partial: true, prevFrom: '2026-12-14', prevTo: '2026-12-15' });
  assert.equal(weekWindow('2026-12-14', '2026-12-22').prevTo, '2026-12-13');
});

test('relative attention needs enough history, then compares with the athlete\'s own middle', () => {
  const today = '2026-12-22';
  assert.equal(attention(muscleDays([session(today, entry(BENCH, 4))]), today).ready, false);
  assert.equal(attention(muscleDays([]), today).ready, false);
  const all = ['back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'abs'].map((m) => entry({ exerciseId: m, name: m, primary: m, secondary: [], loadType: 'weighted' }, 4));
  const sessions = [27, 20, 13, 6].map((d) => session(addDays(today, -d), entry({ ...BENCH, secondary: [] }, 12), ...all));
  const a = attention(muscleDays(sessions), today);
  assert.equal(a.ready, true);
  assert.equal(a.middle, 4);
  assert.deepEqual(a.more.map((r) => r.muscle), ['chest']);
  assert.deepEqual(a.less.map((r) => [r.muscle, r.daysSince]), [['calves', null]]);
});
