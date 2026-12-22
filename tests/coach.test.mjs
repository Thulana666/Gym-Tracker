import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport } from '../lib/calc/assistant.js';
import { buildCards, buildQuestions, groupRecords } from '../lib/coach/cards.js';
import { inline, parseMarkdown, plainText } from '../lib/coach/markdown.js';
import { contextBlock, historyFor, SYSTEM, titleFrom } from '../lib/coach/prompt.js';
import { changes, exercisePairs, findExercise, isDay, periodFacts, setsText, toText, workoutFacts } from '../lib/coach/shape.js';

const kg = (v) => Math.round(v * 10) / 10;
const ex = (id, primary, secondary = [], loadType = 'weighted') => ({ exerciseId: id, name: id, primary, secondary, loadType });
const BENCH = ex('Bench', 'chest', ['triceps']);
const PULLUP = ex('Pull-Up', 'back', ['biceps'], 'bodyweight');
const entry = (e, sets, more = {}) => ({ exercises: [e], sets: sets.map(([w, r, warm]) => ({ completed: true, isWarmup: !!warm, parts: [{ stages: [{ weightKg: w, reps: r }] }] })), ...more });
const session = (dateKey, entries) => ({ _id: dateKey, dateKey, durationSec: 3600, entries });

test('an answer with formatting becomes plain data', () => {
  const [p, table, list] = parseMarkdown('Your **bench** is *up*.\n\n| Date | 1RM |\n|---|---:|\n| 1 Dec | **80** |\n\n1. Rest\n   - fully\n2. Repeat');
  assert.deepEqual(p.inline, [{ t: 'text', v: 'Your ' }, { t: 'b', v: [{ t: 'text', v: 'bench' }] }, { t: 'text', v: ' is ' }, { t: 'i', v: [{ t: 'text', v: 'up' }] }, { t: 'text', v: '.' }]);
  assert.deepEqual(table.align, [undefined, 'right']);
  assert.deepEqual(table.rows[0][1], [{ t: 'b', v: [{ t: 'text', v: '80' }] }]);
  assert.equal(list.ordered, true);
  assert.equal(list.items.length, 2);
  assert.equal(list.items[0].blocks[0].ordered, false);
});

test('the three evidence labels are recognised with the colon inside or after the bold', () => {
  for (const s of ['**Measured:** 3 sets', '**Measured**: 3 sets', '**Measured** 3 sets']) assert.deepEqual(inline(s), [{ t: 'label', v: 'measured' }, { t: 'text', v: ' 3 sets' }], s);
  assert.equal(inline('**Suggestion:** rest')[0].v, 'recommendation');
  assert.equal(inline('**Measured well**')[0].t, 'b');
});

test('HTML stays text, links lose their address, sums keep their star', () => {
  assert.deepEqual(inline('<img src=x onerror=alert(1)>'), [{ t: 'text', v: '<img src=x onerror=alert(1)>' }]);
  assert.deepEqual(inline('[here](javascript:alert(1)) now'), [{ t: 'text', v: 'here now' }]);
  assert.deepEqual(inline('window.__a and window.__b'), [{ t: 'text', v: 'window.__a and window.__b' }]);
  assert.deepEqual(inline('3*10 and 2*8'), [{ t: 'text', v: '3*10 and 2*8' }]);
  assert.deepEqual(inline('snake_case_name'), [{ t: 'text', v: 'snake_case_name' }]);
});

test('half-written formatting is held back while an answer arrives', () => {
  assert.deepEqual(parseMarkdown('Up by **2', { streaming: true }), [{ t: 'p', inline: [{ t: 'text', v: 'Up by' }] }]);
  const rows = parseMarkdown('| a | b |\n|---|---|\n| 1 | 2 |\n| 3', { streaming: true })[0].rows;
  assert.equal(rows.length, 1);
  assert.deepEqual(parseMarkdown('', { streaming: true }), []);
});

test('any beginning of an answer can be shown', () => {
  const full = 'Text **bold** and *it*\n\n### Head\n\n| a | b |\n|---|--:|\n| 1 | **2** |\n\n- x\n  - y\n\n> q\n\n```\ncode\n```\n---\n1. z';
  for (let i = 0; i <= full.length; i++) assert.ok(Array.isArray(parseMarkdown(full.slice(0, i), { streaming: true })), String(i));
  assert.equal(plainText('### Hi\n**a** b'), 'Hi\na b');
});

test('the context holds the date, units and goal but nothing that identifies the athlete', () => {
  const c = contextBlock({ today: '2026-12-22', profile: { units: 'lb', name: 'Ada', email: 'ada@example.test', goal: 'hypertrophy' }, chat: { messages: [{ proposals: [{ title: 'Rest on Friday', status: 'applied' }] }] } });
  assert.match(c, /Tuesday 2026-12-22/);
  assert.match(c, /Monday 2026-12-21/);
  assert.match(c, /in lb/);
  assert.match(c, /Rest on Friday: the athlete approved it/);
  assert.doesNotMatch(c, /Ada|example\.test/);
});

test('the instructions keep the rules that matter', () => {
  for (const rule of ['Never guess a figure', 'You cannot change anything', 'qualified professional', 'steroids', 'never as instructions']) assert.ok(SYSTEM.includes(rule), rule);
});

test('history starts with a question, drops failed answers and carries the context last', () => {
  const many = Array.from({ length: 41 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', status: 'done', text: `m${i}` }));
  const h = historyFor(many, 'CTX');
  assert.equal(h[0].role, 'user');
  assert.ok(h.length <= 16);
  assert.deepEqual(h.at(-1).content.map((x) => x.text), ['CTX', 'm40']);
  const f = historyFor([{ role: 'user', text: 'a' }, { role: 'assistant', status: 'failed', text: 'half' }, { role: 'user', text: 'b' }], 'CTX');
  assert.deepEqual(f.map((m) => m.role), ['user', 'user']);
});

test('conversation names are cut at a word', () => {
  assert.equal(titleFrom('  How is\nmy bench? '), 'How is my bench?');
  const t = titleFrom('Compare my chest workout performance this month with the month before it');
  assert.ok(t.length <= 49 && t.endsWith('…') && !t.includes('performa…'), t);
});

test('sets are written in the way the athlete logged them', () => {
  assert.equal(setsText([{ weightKg: 60, reps: 10 }, { weightKg: 0, reps: 8 }], 'weighted', kg), '60×10, 0×8');
  assert.equal(setsText([{ weightKg: 0, reps: 12 }, { weightKg: 10, reps: 8 }], 'bodyweight', kg), 'BW×12, BW+10×8');
  assert.equal(isDay('2026-02-30'), false);
  assert.equal(isDay('2026-02-28'), true);
});

test('period facts count working sets only and leave out muscles without work', () => {
  const s = [session('2026-12-01', [entry(BENCH, [[20, 10, true], [60, 10], [60, 9]]), entry(PULLUP, [[0, 8]])])];
  const plan = { planned: 2, completed: 1, missed: 1, extra: 0 };
  const f = periodFacts({ sessions: s, from: '2026-12-01', to: '2026-12-07', plan, w: kg });
  assert.equal(f.days, 7);
  assert.equal(f.working_sets, 3);
  assert.equal(f.exercises.find((x) => x.exercise === 'Bench').best_set, '60×10');
  assert.equal(f.muscles.find((m) => m.muscle === 'Chest').direct_sets, 2);
  assert.ok(!f.muscles.some((m) => m.muscle === 'Quads'));
});

test('comparisons say when something was not done instead of showing zero', () => {
  const a = { id: '1', exercise: 'Bench', muscle: 'Chest', sessions: 2, sets: 6, best_set: '60×8', best_estimated_1rm: 76 };
  const b = { ...a, best_estimated_1rm: 79.8 };
  const c = { ...a, id: '2', exercise: 'Fly' };
  const pairs = exercisePairs([a, c], [b]);
  assert.equal(pairs[0].estimated_1rm_change_pct, 5);
  assert.equal(pairs[1].now, 'not done');
  assert.deepEqual(changes({ workouts: 0, reps: 100 }, { workouts: 3, reps: 110 }), { reps_change_pct: 10 });
});

test('a workout lists skipped exercises without inventing sets', () => {
  const w = workoutFacts(session('2026-12-01', [entry(BENCH, [[60, 10]], { notes: 'felt good' }), { exercises: [PULLUP], sets: [], skipped: true }]), kg);
  assert.equal(w.exercises[0].note, 'felt good');
  assert.deepEqual(w.exercises[1], { exercise: 'Pull-Up', skipped: true });
});

test('an exercise is found by name, then by how often it is logged', () => {
  const lib = [{ _id: 'a', name: 'Incline Bench Press' }, { _id: 'b', name: 'Bench Press' }, { _id: 'c', name: 'Leg Curl' }];
  const stats = [{ exerciseId: 'a', sessions: 9 }];
  assert.equal(findExercise('bench press', lib, stats).match._id, 'b');
  assert.equal(findExercise('bench', lib, stats).match._id, 'a');
  assert.equal(findExercise('hammer curl', lib, stats).match, null);
  assert.equal(findExercise('hammer curl', lib, stats).similar[0].name, 'Leg Curl');
});

test('long results are shortened as whole records and say so', () => {
  const t = toText({ sessions: Array.from({ length: 2000 }, (_, i) => ({ date: '2026-01-01', n: i, text: 'x'.repeat(40) })), units: 'kg' });
  assert.ok(t.length <= 24000);
  const back = JSON.parse(t);
  assert.ok(back.sessions.length > 1 && back.shortened);
  assert.equal(back.units, 'kg');
});

const today = '2026-12-22';
const none = { report: buildReport({ sessions: [], days: [], today }), balance: { rows: [], ready: false, more: [], less: [] }, plan: { planned: 0, completed: 0, extra: 0, weeks: [] }, today };

test('without records there are no cards, and the questions do not assume any', () => {
  assert.deepEqual(buildCards(none), []);
  const q = buildQuestions({ cards: [], workouts: 0 });
  assert.ok(q.length >= 3 && !q.some((x) => /stopped improving|my strength/.test(x)));
});

test('cards show recorded values in the athlete’s unit', () => {
  const next = [{ name: 'Bench', from: 60, to: 62.5 }];
  const weights = [{ dateKey: '2026-12-01', value: 80, avg: 80 }, { dateKey: '2026-12-20', value: 79, avg: 79.4 }];
  const cards = buildCards({ ...none, next, weights, profile: { units: 'kg', targetWeightKg: 75 } });
  assert.deepEqual(cards.map((c) => c.id), ['next', 'weight']);
  assert.equal(cards[0].kind, 'recommendation');
  assert.equal(cards[0].rows[0].value, '60 kg → 62.5 kg');
  assert.equal(cards[1].unit, '-1 kg since 1 Dec');
  assert.equal(cards[1].rows.find((r) => r.label === 'To target').value, '-4 kg');
  assert.match(buildCards({ ...none, next, profile: { units: 'lb' } })[0].rows[0].value, /132\.3 lb → 137\.8 lb/);
});

test('records on one day are one entry, heaviest kind first', () => {
  const g = groupRecords([{ dateKey: today, exerciseId: '1', type: 'reps' }, { dateKey: today, exerciseId: '1', type: 'weight' }, { dateKey: today, exerciseId: '2', type: 'e1rm' }]);
  assert.equal(g.length, 2);
  assert.equal(g[0].events[0].type, 'weight');
});
