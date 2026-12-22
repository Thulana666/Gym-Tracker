import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, countPlan } from '../lib/calc/assistant.js';
import { addDays, weekdayOf } from '../lib/dates.js';

const today = '2026-12-22';
const ex = (id, primary, secondary = [], loadType = 'weighted') => ({ exerciseId: id, name: id, primary, secondary, loadType });
const BENCH = ex('Bench', 'chest', ['triceps']);
const ROW = ex('Row', 'back', ['biceps']);
const SQUAT = ex('Squat', 'quads', ['glutes']);
const entry = (e, n, kg, reps) => ({ exercises: [e], sets: Array.from({ length: n }, () => ({ completed: true, isWarmup: false, parts: [{ stages: [{ weightKg: kg, reps }] }] })) });
const texts = (items) => items.map((i) => `${i.title} ${i.text}`).join('\n');

test('without records every section says what is missing and claims nothing', () => {
  const r = buildReport({ sessions: [], days: [], today });
  for (const key of ['strength', 'muscles', 'exercises', 'consistency', 'load']) {
    assert.deepEqual(r[key].items, [], key);
    assert.ok(r[key].needs, key);
  }
  assert.equal(r.week.now.sessions, 0);
  assert.equal(r.week.before, null);
  assert.equal(r.week.plan.pct, null);
});

// Ten weeks, Monday and Thursday. Bench goes up, squat stays flat, row gets fewer sets.
const sessions = [];
for (let d = addDays(today, -70); d <= today; d = addDays(d, 1)) {
  if (!['mon', 'thu'].includes(weekdayOf(d))) continue;
  const n = sessions.length;
  sessions.push({ _id: String(n), dateKey: d, durationSec: 3600, entries: [entry(BENCH, 5, 40 + 2.5 * Math.floor(n / 4), 8), entry(ROW, 2, 50, 10), entry(SQUAT, 3, 80, 10)] });
}
const days = sessions.map((s) => ({ dateKey: s.dateKey, planned: true, done: true }));
const report = (patch = {}) => buildReport({ sessions, days, today, ...patch });

test('trends, balance and strength come from the logged sets', () => {
  const r = report();
  assert.deepEqual(r.exercises.groups.improving.map((x) => x.name), ['Bench']);
  assert.deepEqual(r.exercises.groups.steady.map((x) => x.name).sort(), ['Row', 'Squat']);
  assert.match(texts(r.muscles.items), /Chest got more direct work than back 10 direct sets against 4/);
  assert.match(texts(r.muscles.items), /Triceps also worked indirectly About 5 indirect sets in the last 7 days from Bench, on top of 0 direct/);
  assert.match(texts(r.muscles.items), /No direct sets in the last 4 weeks/);
  assert.match(texts(r.exercises.items), /Squat has stayed about the same/);
  const bench = r.strength.rows.find((x) => x.name === 'Bench');
  assert.ok(bench.diff > 0);
  assert.equal(r.strength.rows.find((x) => x.name === 'Squat').diff, 0);
  assert.equal(r.week.now.workingSets, 10);
  assert.equal(r.week.before.workingSets, 10);
});

test('estimates and suggestions are labelled as such', () => {
  const r = report();
  assert.ok(r.muscles.items.filter((i) => /indirect/.test(i.text)).every((i) => i.kind === 'estimate'));
  assert.ok(r.exercises.items.every((i) => i.kind === 'recommendation'));
  assert.equal(r.strength.items[0].kind, 'estimate');
});

test('more volume than usual is noticed; usual volume is not a warning', () => {
  assert.match(texts(report().load.items), /Weekly volume 20 working sets/);
  const big = sessions.map((s, i) => (i >= sessions.length - 2 ? { ...s, entries: [entry(BENCH, 12, 40, 8), entry(ROW, 8, 50, 10)] } : s));
  const items = buildReport({ sessions: big, days, today }).load.items;
  assert.ok(items.some((i) => i.title === 'More volume than usual' && i.tone === 'attention'));
});

test('planned against completed, month by month', () => {
  const list = [
    { dateKey: '2026-12-18', planned: true, done: true },
    { dateKey: '2026-12-19', planned: true, done: false },
    { dateKey: '2026-12-20', planned: false, done: true },
    { dateKey: today, planned: true, done: false },
  ];
  assert.deepEqual(countPlan(list, '2026-12-01', today, today), { planned: 2, completed: 1, missed: 1, extra: 1, pct: 50 });
  const mixed = days.map((d) => (d.dateKey < '2026-12-01' && d.dateKey >= '2026-11-16' ? { ...d, done: false } : d));
  const c = report({ days: mixed }).consistency;
  assert.match(texts(c.items), /More consistent than last month This month so far: 6 of 6 planned sessions \(100%\)/);
  assert.ok(!/fail|lazy|behind/i.test(texts(c.items)));
});

test('a ready progression is offered once and skipped after a decision', () => {
  const analysis = { status: 'ready', repMax: 12, currentWeight: 40, suggestedWeight: 42.5 };
  const item = { exercise: { _id: 'b', name: 'Bench' }, analysis, decision: null };
  const overload = { groups: [{ items: [item, item] }] };
  const ready = (o) => report({ overload: o }).exercises.items.filter((i) => /ready for more weight/.test(i.title));
  assert.equal(ready(overload).length, 1);
  assert.match(ready(overload)[0].text, /42\.5 kg, if you agree/);
  assert.equal(ready({ groups: [{ items: [{ ...item, decision: { action: 'reject' } }] }] }).length, 0);
});

test('records are counted from stored events only', () => {
  assert.ok(!/new record/.test(texts(report().strength.items)));
  const prs = [{ dateKey: addDays(today, -3), exerciseName: 'Bench', type: 'weight' }];
  assert.match(texts(report({ prs }).strength.items), /1 new record In the last 30 days: Bench\./);
});
