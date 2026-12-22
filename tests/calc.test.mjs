import { test } from 'node:test';
import assert from 'node:assert/strict';
import { epley, sessionTotals, exerciseSessionStats } from '../lib/calc/sets.js';
import { computePRTimeline, checkSetPR, bumpBests } from '../lib/calc/prs.js';
import { analyzeProgression } from '../lib/calc/overload.js';
import { plannedTemplateId, modeAt, gymClosed, scheduleModes, modeName, describeWeek } from '../lib/schedule.js';
import { POYA_DAYS, POYA_THROUGH } from '../data/poya.js';
import { readiness } from '../lib/calc/recovery.js';
import { muscleVolume } from '../lib/calc/analytics.js';
import { addDays, startOfWeek, weekdayOf } from '../lib/dates.js';
import { suggestTargets, macrosFor } from '../lib/calc/nutrition.js';

const EX = { exerciseId: 'a', name: 'Incline Bench Press', primary: 'chest', secondary: ['shoulders', 'triceps'], equipment: 'barbell', loadType: 'weighted' };
const set = (w, r, extra = {}) => ({ completed: true, isWarmup: false, parts: [{ stages: [{ weightKg: w, reps: r }] }], ...extra });
const session = (id, dateKey, sets, ex = EX) => ({ _id: id, dateKey, entries: [{ exercises: [ex], sets }] });

test('epley only for 1–15 reps', () => {
  assert.equal(epley(100, 1), 100);
  assert.equal(Math.round(epley(40, 10) * 10) / 10, 53.3);
  assert.equal(epley(40, 20), null);
  assert.equal(epley(0, 10), null);
});

test('totals ignore warm-ups and incomplete sets; dropsets add volume', () => {
  const s = session('s', '2026-01-01', [
    set(20, 10, { isWarmup: true }),
    set(40, 10),
    { completed: true, parts: [{ stages: [{ weightKg: 40, reps: 12 }, { weightKg: 30, reps: 8 }] }] },
    set(40, 9, { completed: false }),
  ]);
  const t = sessionTotals(s);
  assert.equal(t.workingSets, 2);
  assert.equal(t.reps, 30);
  assert.equal(t.volumeKg, 400 + 480 + 240);
  const st = exerciseSessionStats(s, 'a');
  assert.equal(st.topWeight, 40);
  assert.equal(st.topReps, 12);
});

test('first exposure is a baseline, not a PR; rep PR needs the exact same weight', () => {
  const sessions = [
    session('1', '2026-01-01', [set(40, 8), set(40, 8)]),
    session('2', '2026-01-08', [set(40, 10), set(40, 9)]),
    session('3', '2026-01-15', [set(35, 15), set(35, 14)]),
    session('4', '2026-01-22', [set(42.5, 6), set(40, 10)]),
  ];
  const { events } = computePRTimeline(sessions, 'a');
  assert.ok(!events.some((e) => e.sessionId === '1'), 'no PR on first session');
  assert.ok(events.some((e) => e.sessionId === '2' && e.type === 'reps' && e.value === 10));
  assert.ok(!events.some((e) => e.sessionId === '3' && e.type === 'reps'), 'lighter weight never seen before is not a rep PR');
  assert.ok(events.some((e) => e.sessionId === '4' && e.type === 'weight' && e.value === 42.5));
});

test('volume PR is invalid when more sets than ever were done', () => {
  const sessions = [
    session('1', '2026-01-01', [set(40, 10), set(40, 10)]),
    session('2', '2026-01-08', [set(40, 10), set(40, 10), set(40, 10)]),
  ];
  const { events } = computePRTimeline(sessions, 'a');
  assert.ok(!events.some((e) => e.type === 'volume'));
});

test('live PR preview fires once per new best', () => {
  let bests = { hasHistory: true, maxWeight: 40, maxE1rm: 53.3, repBest: { '40.00': 10 } };
  assert.deepEqual(checkSetPR(bests, { weightKg: 40, reps: 10, loadType: 'weighted' }), []);
  const pr = checkSetPR(bests, { weightKg: 40, reps: 11, loadType: 'weighted' });
  assert.equal(pr[0].type, 'reps');
  bests = bumpBests(bests, { weightKg: 40, reps: 11, loadType: 'weighted' });
  assert.deepEqual(checkSetPR(bests, { weightKg: 40, reps: 11, loadType: 'weighted' }), []);
});

test('double progression follows the 8–12 example', () => {
  const opts = { repMin: 8, repMax: 12, increment: 2.5, targetSets: 3 };
  const h = (id, reps) => ({ sessionId: id, dateKey: '2026-01-0' + id, sets: reps.map((r) => ({ weightKg: 30, reps: r })) });
  assert.equal(analyzeProgression([h('1', [8, 8, 8])], opts).status, 'building');
  assert.equal(analyzeProgression([h('1', [8, 8, 8]), h('2', [10, 10, 9])], opts).status, 'building');
  const ready = analyzeProgression([h('1', [8, 8, 8]), h('2', [10, 10, 9]), h('3', [12, 12, 12])], opts);
  assert.equal(ready.status, 'ready');
  assert.equal(ready.suggestedWeight, 32.5);
  const confirm = analyzeProgression([h('3', [12, 12, 12])], { ...opts, requiredSessions: 2 });
  assert.equal(confirm.status, 'confirming');
  const stalled = analyzeProgression([h('1', [10, 10, 9]), h('2', [10, 9, 9]), h('3', [10, 9, 9])], opts);
  assert.equal(stalled.status, 'stalled');
});

test('schedule modes, vacation Friday rest and overrides', () => {
  const program = {
    schedules: {
      university: { fri: 'upper', sat: null },
      vacation: { fri: null, sat: 'chest' },
    },
  };
  const profile = { scheduleMode: 'vacation', scheduleModeHistory: [{ mode: 'university', from: '2026-01-01' }, { mode: 'vacation', from: '2026-12-01' }] };
  assert.equal(weekdayOf('2026-12-18'), 'fri');
  assert.equal(plannedTemplateId('2026-12-18', program, profile), null);
  assert.equal(plannedTemplateId('2026-11-20', program, profile), 'upper');
  assert.equal(modeAt('2026-11-20', profile), 'university');
  assert.equal(plannedTemplateId('2026-12-19', program, profile), 'chest');
  assert.equal(plannedTemplateId('2026-12-18', program, profile, { '2026-12-18': 'chest' }), 'chest');
});

test('schedule modes: defaults, added and removed ones', () => {
  assert.deepEqual(scheduleModes({}).map((m) => m.key), ['university', 'vacation']);
  assert.deepEqual(scheduleModes({ modes: [] }).map((m) => m.key), ['university', 'vacation']);
  const week = { mon: 'legs', wed: 'push' };
  const program = { modes: [{ key: 'university', label: 'Semester' }, { key: 'm1', label: 'Exams', archived: true }], schedules: { university: {}, m1: week } };
  assert.deepEqual(scheduleModes(program).map((m) => m.label), ['Semester']);
  assert.equal(scheduleModes(program, { archived: true }).length, 2);
  // A removed mode still decides what was planned on the days that used it.
  const profile = { scheduleMode: 'university', scheduleModeHistory: [{ mode: 'm1', from: '2026-12-01' }, { mode: 'university', from: '2026-12-15' }] };
  assert.equal(plannedTemplateId('2026-12-07', program, profile), 'legs');
  assert.equal(plannedTemplateId('2026-12-21', program, profile), null);
  assert.equal(modeName(program.modes, 'm1'), 'Exams schedule');
  assert.equal(modeName(undefined, 'vacation', 'mode'), 'Vacation mode');
  assert.equal(modeName([{ key: 'a', label: 'Night schedule' }], 'a'), 'Night schedule');
  assert.equal(modeName(program.modes, 'gone'), 'Other schedule');
});

test('a week is described by its sessions and rest days', () => {
  const w = (...days) => Object.fromEntries(days.map((d) => [d, 'x']));
  assert.equal(describeWeek({}), 'Rest every day');
  assert.equal(describeWeek(undefined), 'Rest every day');
  assert.equal(describeWeek(w('mon')), '1 session, 6 rest days');
  assert.equal(describeWeek(w('mon', 'tue', 'wed', 'thu', 'fri')), '5 sessions, rest Sat and Sun');
  assert.equal(describeWeek(w('mon', 'tue', 'thu', 'fri')), '4 sessions, rest Wed, Sat and Sun');
  assert.equal(describeWeek(w('mon', 'tue', 'wed', 'thu', 'sat', 'sun')), '6 sessions, rest Fri');
  assert.equal(describeWeek(w('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun')), '7 sessions, no rest day');
});

test('Poya days are rest days unless a session is put there by hand', () => {
  const daily = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, 'push']));
  const program = { schedules: { university: daily, vacation: daily } };
  const profile = { scheduleMode: 'university' };
  assert.equal(gymClosed('2026-12-23'), 'Unduvap Poya');
  assert.equal(gymClosed('2026-12-24'), null);
  assert.equal(gymClosed(''), null);
  assert.equal(plannedTemplateId('2026-12-22', program, profile), 'push');
  assert.equal(plannedTemplateId('2026-12-23', program, profile), null);
  assert.equal(plannedTemplateId('2026-12-23', program, profile, { '2026-12-23': 'legs' }), 'legs');
});

test('the Poya list has no gaps or typos: one every lunar month up to its stated end', () => {
  const keys = Object.keys(POYA_DAYS);
  assert.deepEqual(keys, [...keys].sort());
  assert.equal(keys.filter((k) => k.startsWith('2026')).length, 13);
  assert.equal(keys.filter((k) => k.startsWith('2027')).length, 12);
  for (let i = 1; i < keys.length; i++) {
    const gap = (Date.parse(keys[i]) - Date.parse(keys[i - 1])) / 86400000;
    assert.ok(gap === 29 || gap === 30, `${keys[i - 1]} to ${keys[i]}: ${gap} days`);
  }
  assert.ok((Date.parse(POYA_THROUGH) - Date.parse(keys.at(-1))) / 86400000 < 29);
});

test('direct vs indirect muscle sets', () => {
  const v = muscleVolume([session('1', '2026-01-01', [set(40, 10), set(40, 10)])]);
  assert.equal(v.chest.direct, 2);
  assert.equal(v.triceps.indirect, 1);
  assert.equal(v.triceps.direct, 0);
});

test('dates', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(startOfWeek('2026-12-20'), '2026-12-14');
});

test('readiness and nutrition estimates', () => {
  assert.equal(readiness({ sleepHours: 8, sleepQuality: 5, soreness: 1, fatigue: 1, energy: 5, stress: 1 }).score, 100);
  assert.ok(readiness({ sleepHours: 4, sleepQuality: 1, soreness: 5, fatigue: 5, energy: 1, stress: 5 }).score < 20);
  const t = suggestTargets({ weightKg: 60, heightCm: 163, age: 22, sex: 'male' });
  assert.ok(t.calories > 2000 && t.calories < 3200);
  assert.equal(t.proteinG, 108);
  assert.equal(macrosFor({ kcal: 165, protein: 31 }, 200).protein, 62);
});

test('weight hints say what number to log for each kind of equipment', async () => {
  const { weightHint, EQUIPMENT } = await import('../lib/constants.js');
  assert.equal(weightHint({ equipment: 'barbell', loadType: 'weighted' }), 'total, bar included');
  assert.equal(weightHint({ equipment: 'dumbbell', loadType: 'weighted' }), 'one dumbbell');
  assert.equal(weightHint({ equipment: 'plate-loaded', loadType: 'weighted' }), 'all plates, both sides');
  assert.equal(weightHint({ equipment: 'cable', loadType: 'weighted' }), 'the stack number');
  assert.equal(weightHint({ equipment: 'bodyweight', loadType: 'bodyweight' }), 'added weight only');
  assert.equal(weightHint({ equipment: 'cardio-machine', loadType: 'duration' }), '');
  assert.equal(weightHint(null), '');
  // every weighted equipment type a library exercise can use has a hint
  for (const e of EQUIPMENT.filter((x) => x.increment > 0 && x.key !== 'bodyweight')) {
    assert.ok(weightHint({ equipment: e.key, loadType: 'weighted' }), e.key);
  }
});
