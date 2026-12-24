import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareCard } from '../lib/calc/shareCard.js';

const ex = (id, name, loadType = 'weighted') => ({ exerciseId: id, name, loadType });
const set = (parts, over = {}) => ({ completed: true, isWarmup: false, parts: parts.map((stages) => ({ stages: stages.map(([weightKg, reps]) => ({ weightKg, reps })) })), ...over });
const entry = (exercises, sets, over = {}) => ({ kind: exercises.length > 1 ? 'superset' : 'straight', skipped: false, notes: 'PRIVATE entry', exercises, sets, ...over });
const session = (entries, over = {}) => ({ templateName: 'Push', dateKey: '2026-12-24', durationSec: 3900, bodyweightKg: 87.35, notes: 'PRIVATE note', entries, ...over });

const bench = entry([ex('1', 'Bench Press')], [set([[[40, 10]]], { isWarmup: true }), set([[[80, 8]]]), set([[[82.5, 6]]]), set([[[82.5, 7], [60, 10]]])]);

test('shows the heaviest working set, then the most reps, and leaves warm-ups out', () => {
  const card = shareCard({ session: session([bench]) });
  assert.deepEqual(card.rows, [{ name: 'Bench Press', sets: 3, record: false, best: '82.5 kg × 7' }]);
  assert.deepEqual(card.headline, { value: '2,313', unit: 'kg', label: 'lifted in total' }); // 640 + 495 + 577.5 + 600
  assert.deepEqual(card.stats.map((s) => `${s.value} ${s.label}`), ['1h 05m Time', '3 Working sets', '31 Reps', '1 Exercise']);
  assert.equal(card.date, 'Thu, 24 Dec 2026');
});

test('a superset gives each exercise its own row, and a repeated exercise stays one row', () => {
  const pair = entry([ex('2', 'Lateral Raise'), ex('3', 'Rear Raise')], [set([[[10, 12]], [[8, 15]]]), set([[[12, 10]], [[8, 14]]])]);
  const again = entry([ex('2', 'Lateral Raise')], [set([[[14, 8]]])]);
  const { rows } = shareCard({ session: session([pair, again, { ...bench, skipped: true }]) });
  assert.deepEqual(rows.map((r) => [r.name, r.sets, r.best]), [['Lateral Raise', 3, '14 kg × 8'], ['Rear Raise', 2, '8 kg × 15']]);
});

test('uses the chosen units', () => {
  const card = shareCard({ session: session([bench]), units: 'lb' });
  assert.equal(card.rows[0].best, '181.9 lb × 7');
  assert.equal(card.headline.unit, 'lb');
  assert.equal(card.headline.value, '5,099');
});

test('marks and counts the records of this session only when there are some', () => {
  const withRecord = shareCard({ session: session([bench]), prs: [{ exerciseId: '1', type: 'weight' }, { exerciseId: '1', type: 'reps' }] });
  assert.equal(withRecord.rows[0].record, true);
  assert.deepEqual(withRecord.stats[3], { value: '2', label: 'New records' });
  assert.ok(!JSON.stringify(shareCard({ session: session([bench]) })).includes('ecord"}'));
});

test('never carries body weight or notes, nor a total that gives body weight away', () => {
  const pull = entry([ex('4', 'Pull-Up', 'bodyweight')], [set([[[0, 10]]]), set([[[5, 8]]])]);
  const plank = entry([ex('5', 'Plank', 'duration')], [set([[[0, 60]]]), set([[[0, 75]]])]);
  const alone = shareCard({ session: session([pull, plank]) });
  assert.deepEqual(alone.headline, { value: '4', unit: 'sets', label: 'completed' });
  assert.deepEqual(alone.rows.map((r) => r.best), ['+5 kg × 8', '75 s']);
  assert.deepEqual(alone.stats.map((s) => s.label), ['Time', 'Reps', 'Exercises']);
  for (const card of [alone, shareCard({ session: session([pull, bench]) })]) {
    const text = JSON.stringify(card);
    for (const secret of ['87.35', 'PRIVATE', 'bodyweight']) assert.ok(!text.includes(secret), secret);
  }
  assert.equal(shareCard({ session: session([entry([ex('4', 'Pull-Up', 'bodyweight')], [set([[[0, 1]]])])]) }).rows[0].best, '1 rep');
});

test('a cardio session shows its minutes, and an empty one has no picture', () => {
  const walk = shareCard({ session: session([], { cardio: { type: 'incline_walk', minutes: 40 } }) });
  assert.deepEqual(walk.headline, { value: '40', unit: 'min', label: 'of cardio' });
  assert.deepEqual(walk.stats.map((s) => s.label), ['Time']);
  assert.equal(shareCard({ session: session([{ ...bench, skipped: true, sets: [] }]) }), null);
});
