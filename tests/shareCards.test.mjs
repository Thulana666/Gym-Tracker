import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  achievementsCard,
  badgeCard,
  cardioCard,
  cardioSessionCard,
  exerciseCard,
  mealPlanCard,
  measurementsCard,
  musclesCard,
  nutritionDayCard,
  nutritionTrendCard,
  overviewCard,
  periodCard,
  photosCard,
  planCard,
  recordsCard,
  recoveryCard,
  weekPlanCard,
  weightCard,
  workoutCard,
} from '../lib/calc/shareCards.js';

const ex = (id, name, loadType = 'weighted') => ({ exerciseId: id, name, loadType });
const set = (parts, over = {}) => ({ completed: true, isWarmup: false, parts: parts.map((stages) => ({ stages: stages.map(([weightKg, reps]) => ({ weightKg, reps })) })), ...over });
const entry = (exercises, sets, over = {}) => ({ kind: exercises.length > 1 ? 'superset' : 'straight', skipped: false, notes: 'PRIVATE entry', exercises, sets, ...over });
const session = (entries, over = {}) => ({ templateName: 'Push', dateKey: '2026-12-24', durationSec: 3900, bodyweightKg: 87.35, notes: 'PRIVATE note', entries, ...over });

const bench = entry([ex('1', 'Bench Press')], [set([[[40, 10]]], { isWarmup: true }), set([[[80, 8]]]), set([[[82.5, 6]]]), set([[[82.5, 7], [60, 10]]])]);

test('shows the heaviest working set, then the most reps, and leaves warm-ups out', () => {
  const card = workoutCard({ session: session([bench]) });
  assert.deepEqual(card.table.rows, [{ name: 'Bench Press', mid: '3', value: '82.5 kg × 7' }]);
  assert.equal(card.extra.part, 'table');
  assert.deepEqual(card.headline, { value: '2,313', unit: 'kg', label: 'lifted in total' }); // 640 + 495 + 577.5 + 600
  assert.deepEqual(card.stats.map((s) => `${s.value} ${s.label}`), ['1h 05m Time', '3 Working sets', '31 Reps', '1 Exercise']);
  assert.equal(card.date, 'Thu, 24 Dec 2026');
});

test('a superset gives each exercise its own row, and a repeated exercise stays one row', () => {
  const pair = entry([ex('2', 'Lateral Raise'), ex('3', 'Rear Raise')], [set([[[10, 12]], [[8, 15]]]), set([[[12, 10]], [[8, 14]]])]);
  const again = entry([ex('2', 'Lateral Raise')], [set([[[14, 8]]])]);
  const { rows } = workoutCard({ session: session([pair, again, { ...bench, skipped: true }]) }).table;
  assert.deepEqual(rows.map((r) => [r.name, r.mid, r.value]), [['Lateral Raise', '3', '14 kg × 8'], ['Rear Raise', '2', '8 kg × 15']]);
});

test('uses the chosen units', () => {
  const card = workoutCard({ session: session([bench]), units: 'lb' });
  assert.equal(card.table.rows[0].value, '181.9 lb × 7');
  assert.equal(card.headline.unit, 'lb');
  assert.equal(card.headline.value, '5,099');
});

test('marks and counts the records of this session only when there are some', () => {
  const withRecord = workoutCard({ session: session([bench]), prs: [{ exerciseId: '1', type: 'weight' }, { exerciseId: '1', type: 'reps' }] });
  assert.equal(withRecord.table.rows[0].tag, 'PR');
  assert.deepEqual(withRecord.stats[3], { value: '2', label: 'New records' });
  assert.ok(!JSON.stringify(workoutCard({ session: session([bench]) })).includes('ecord"}'));
});

test('never carries body weight or notes, nor a total that gives body weight away', () => {
  const pull = entry([ex('4', 'Pull-Up', 'bodyweight')], [set([[[0, 10]]]), set([[[5, 8]]])]);
  const plank = entry([ex('5', 'Plank', 'duration')], [set([[[0, 60]]]), set([[[0, 75]]])]);
  const alone = workoutCard({ session: session([pull, plank]) });
  assert.deepEqual(alone.headline, { value: '4', unit: 'sets', label: 'completed' });
  assert.deepEqual(alone.table.rows.map((r) => r.value), ['+5 kg × 8', '75 s']);
  assert.deepEqual(alone.stats.map((s) => s.label), ['Time', 'Reps', 'Exercises']);
  for (const card of [alone, workoutCard({ session: session([pull, bench]) })]) {
    const text = JSON.stringify(card);
    for (const secret of ['87.35', 'PRIVATE', 'bodyweight']) assert.ok(!text.includes(secret), secret);
  }
  assert.equal(workoutCard({ session: session([entry([ex('4', 'Pull-Up', 'bodyweight')], [set([[[0, 1]]])])]) }).table.rows[0].value, '1 rep');
});

test('a cardio session shows its minutes, and an empty one has no picture', () => {
  const walk = workoutCard({ session: session([], { cardio: { type: 'incline_walk', minutes: 40 } }) });
  assert.deepEqual(walk.headline, { value: '40', unit: 'min', label: 'of cardio' });
  assert.deepEqual(walk.stats.map((s) => s.label), ['Time']);
  assert.equal(workoutCard({ session: session([{ ...bench, skipped: true, sets: [] }]) }), null);
});

const days = (from, map = {}) =>
  Array.from({ length: 7 }, (_, i) => {
    const dateKey = new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10);
    return { dateKey, status: 'missed', planned: { name: 'PLANNED' }, sessions: map[i] || [] };
  });
const done = (templateName, over = {}) => ({ templateName, durationSec: 3600, prCount: 0, totals: { workingSets: 20, reps: 200, volumeKg: 5000 }, ...over });
const labels = (card) => card.stats.map((s) => `${s.value} ${s.label}`);

test('a week lists what was done and never what was missed or planned', () => {
  const card = periodCard({ days: days('2026-12-21', { 0: [done('Push')], 2: [done('Legs', { prCount: 2 })] }), cardioMinutes: 30 });
  assert.deepEqual(card.headline, { value: '2', unit: 'workouts', label: 'completed' });
  assert.equal(card.date, '21 – 27 Dec 2026');
  assert.deepEqual(labels(card), ['10,000 kg Volume', '40 Working sets', '2h 00m Time trained', '2 New records']);
  assert.deepEqual(card.figure.weeks[0].map((d) => d.state), ['done', 'none', 'pr', 'none', 'none', 'none', 'none']);
  assert.deepEqual(card.table.rows[1], { name: 'Wed · Legs', mid: '20', value: '1h 00m', tag: 'PR' });
  assert.doesNotMatch(JSON.stringify(card), /missed|planned/i);
  assert.equal(periodCard({ days: days('2026-12-21') }), null);
});

test('a month starts on its weekday and ends today while it is running', () => {
  const month = Array.from({ length: 31 }, (_, i) => ({ dateKey: `2026-12-${String(i + 1).padStart(2, '0')}`, sessions: i === 0 ? [done('Push')] : [] }));
  const card = periodCard({ days: month, view: 'month', today: '2026-12-25' });
  assert.equal(card.title, 'December 2026');
  assert.equal(card.date, '1 – 25 Dec 2026');
  assert.equal(card.figure.weeks[0][0], null); // 1 December 2026 is a Tuesday
  assert.deepEqual(card.figure.weeks[0][1], { n: 1, state: 'done' });
  assert.equal(card.figure.weeks.length, 5);
  assert.equal(card.table, undefined);
});

test('body weight shows the last weigh-in, the change and the average, in the chosen units', () => {
  const points = [{ dateKey: '2026-12-01', value: 74 }, { dateKey: '2026-12-08', value: 74.6 }, { dateKey: '2026-12-10', value: 75 }];
  const card = weightCard({ points, targetKg: 80 });
  assert.deepEqual(card.headline, { value: '75', unit: 'kg', label: 'weighed on 10 December' });
  assert.deepEqual(labels(card), ['+1 kg Since 1 Dec', '74.8 kg 7-day average', '80 kg Target']);
  assert.deepEqual(card.figure.points[2], { x: 9, y: 74.8, dot: 75 });
  assert.equal(weightCard({ points, units: 'lb' }).headline.value, '165.3');
  assert.equal(weightCard({ points: [points[0]] }).figure, undefined);
  assert.equal(weightCard({ points: [] }), null);
});

test('measurements show the change only when there is an earlier one', () => {
  const card = measurementsCard({ rows: [{ label: 'Chest', value: 102, unit: 'cm', change: 1.5, dateKey: '2026-12-20' }, { label: 'Waist', value: 82, unit: 'cm', change: null, dateKey: '2026-12-01' }] });
  assert.deepEqual(card.table.rows, [{ name: 'Chest', mid: '+1.5', value: '102 cm' }, { name: 'Waist', mid: '', value: '82 cm' }]);
  assert.equal(card.date, '20 Dec 2026');
  assert.equal(measurementsCard({ rows: [] }), null);
});

test('photos keep body weight off until it is asked for, and never carry the note', () => {
  const photo = (id, dateKey, weightKg) => ({ _id: id, dateKey, weightKg, category: 'front_relaxed', note: 'PRIVATE', milestone: 'PRIVATE' });
  const card = photosCard({ photos: [photo('a', '2026-10-01', 74), photo('b', '2026-12-10', 76.5)] });
  assert.equal(card.title, '70 days');
  assert.deepEqual([card.extra.part, card.extra.on], ['stats', false]);
  assert.deepEqual(labels(card), ['74 kg Before', '76.5 kg After', '+2.5 kg Change']);
  assert.ok(!JSON.stringify(card).includes('PRIVATE'));
  assert.equal(photosCard({ photos: [photo('a', '2026-10-01')] }).extra, undefined);
});

test('a food day compares with its targets, and keeps the foods off until they are asked for', () => {
  const totals = { kcal: 2741, protein: 163, carbs: 300, fat: 80, fibre: 0, waterMl: 2500 };
  const foods = [{ name: 'Rice', grams: 200, kcal: 260 }, { name: 'Shake', kcal: 300 }];
  const card = nutritionDayCard({ dateKey: '2026-12-24', totals, targets: { calories: 2900, proteinG: 180, waterMl: 3000 }, foods });
  assert.deepEqual(card.headline, { value: '2,741', unit: 'kcal', label: 'of a 2,900 kcal target' });
  assert.deepEqual(card.figure.rows.map((r) => r.value), ['163 / 180 g', '300 g', '80 g', '2.5 / 3 L']);
  assert.deepEqual([card.extra.part, card.extra.on], ['table', false]);
  assert.deepEqual(card.table.rows[1], { name: 'Shake', mid: '', value: '300' });
  const plain = nutritionDayCard({ dateKey: '2026-12-24', totals, foods });
  assert.equal(plain.figure, undefined);
  assert.equal(plain.stats.length, 4);
  assert.equal(nutritionDayCard({ dateKey: '2026-12-24', totals: { waterMl: 0 }, foods: [] }), null);
  assert.equal(nutritionDayCard({ dateKey: '2026-12-24', totals: { waterMl: 500 }, foods: [] }).headline.unit, 'L');
});

test('nutrition averages leave days that were not logged empty', () => {
  const series = [{ dateKey: '2026-12-01', logged: true, kcal: 2500 }, { dateKey: '2026-12-02', logged: false, kcal: 0 }];
  const card = nutritionTrendCard({ series, avgKcal: 2500, avgProtein: 160, daysLogged: 1, proteinHitDays: 0, targets: { calories: 2900 } });
  assert.deepEqual(card.figure.values, [2500, null]);
  assert.equal(card.figure.line.value, 2900);
  assert.deepEqual(labels(card), ['160 g Average protein', '1 Day logged']);
  assert.equal(nutritionTrendCard({ series, daysLogged: 0 }), null);
});

test('a meal plan day adds up its meals', () => {
  const card = mealPlanCard({ day: 'mon', meals: [{ meal: 'breakfast', name: 'Oats', kcal: 500 }], totals: { kcal: 500, protein: 30, carbs: 70, fat: 10 } });
  assert.equal(card.title, 'Monday’s meals');
  assert.deepEqual(card.table.rows, [{ name: 'Oats', mid: 'Breakfast', value: '500' }]);
  assert.equal(mealPlanCard({ day: 'mon', meals: [], totals: {} }), null);
});

test('cardio uses this week, or the whole period in a week without any', () => {
  const weeks = [{ period: '2026-12-14', minutes: 60, sessions: 2 }, { period: '2026-12-21', minutes: 40, sessions: 1 }];
  const card = cardioCard({ weeks, today: '2026-12-25' });
  assert.deepEqual(card.headline, { value: '40', unit: 'min', label: 'this week' });
  assert.deepEqual(labels(card), ['1 Session this week', '100 min In 2 weeks', '50 min A week on average']);
  assert.deepEqual(cardioCard({ weeks, today: '2027-01-01' }).headline, { value: '100', unit: 'min', label: 'in 2 weeks' });
  assert.equal(cardioCard({ weeks: [], today: '2026-12-25' }), null);
  const one = cardioSessionCard({ type: 'running', dateKey: '2026-12-24', minutes: 30, distanceKm: 5.25, avgHr: 171, maxHr: 188, notes: 'PRIVATE' });
  assert.deepEqual(labels(one), ['5.25 km Distance']);
  assert.doesNotMatch(JSON.stringify(one), /171|188|PRIVATE/);
});

test('achievements show what was earned, not what is locked', () => {
  const earned = { key: 'first-workout', title: 'First Workout', detail: 'Complete your first logged workout.', tier: 'bronze', unlockedAt: '2026-12-01T10:00:00Z' };
  const achievements = [earned, { key: 'x', title: 'LOCKED', tier: 'gold', progress: 3, target: 10 }];
  const card = achievementsCard({ achievements, streaks: { current: 1, best: 1 }, totals: { workouts: 5, prs: 0, volume: 0 }, today: '2026-12-25' });
  assert.deepEqual(card.headline, { value: '1', unit: 'badge', label: 'earned' });
  assert.ok(!JSON.stringify(card).includes('LOCKED'));
  assert.equal(achievementsCard({ achievements, streaks: { current: 3 }, totals: {}, today: '2026-12-25' }).headline.unit, 'weeks');
  assert.equal(achievementsCard({ achievements: [achievements[1]], streaks: { current: 0 }, totals: {}, today: '2026-12-25' }), null);
  assert.equal(badgeCard(earned).figure.label, 'Bronze badge');
  assert.equal(badgeCard(achievements[1]), null);
});

test('progress leaves out the plan and what was missed', () => {
  const summary = { sessions: 40, perWeek: 4.2, volumeKg: 200000, workingSets: 900, reps: 9000, avgDurationSec: 3600, prs: 12, missed: 7, planned: 47, completionPct: 85 };
  const card = overviewCard({ summary, periods: [{ period: '2026-12-14', volumeKg: 9000 }, { period: '2026-12-21', volumeKg: 8000 }], from: '2026-10-01', today: '2026-12-25' });
  assert.deepEqual(labels(card), ['200,000 kg Volume', '900 Working sets', '1h 00m Average workout', '12 Records']);
  assert.doesNotMatch(JSON.stringify(card), /85|missed|planned|Reps/);
  assert.equal(overviewCard({ summary: { sessions: 0 }, periods: [] }), null);
});

test('an exercise shows its best, and body weight cannot be worked out from a bodyweight one', () => {
  const bests = { hasHistory: true, maxWeight: 100, maxWeightReps: 5, maxE1rm: 116.7, maxVolume: 3000, sessions: 2, lastDateKey: '2026-12-20' };
  const series = [{ dateKey: '2026-12-01', topWeight: 90, topReps: 6 }, { dateKey: '2026-12-20', topWeight: 100, topReps: 5 }];
  const squat = exerciseCard({ exercise: { name: 'Squat', loadType: 'weighted' }, bests, series });
  assert.deepEqual(squat.headline, { value: '100', unit: 'kg', label: '× 5, heaviest set' });
  assert.equal(squat.stats[0].label, 'Estimated 1RM');
  assert.deepEqual(squat.figure.points, [{ x: 0, y: 90 }, { x: 19, y: 100 }]);
  const pull = exerciseCard({ exercise: { name: 'Pull-Up', loadType: 'bodyweight' }, bests: { ...bests, maxWeight: 0, maxWeightReps: 12, maxE1rm: 122.4, maxVolume: 4321 }, series });
  assert.deepEqual(pull.headline, { value: '12', unit: 'reps', label: 'best set' });
  assert.doesNotMatch(JSON.stringify(pull), /4,?321|122/);
  assert.equal(exerciseCard({ exercise: { name: 'Squat', loadType: 'weighted' }, bests: { hasHistory: false, sessions: 0 } }), null);
  const both = recordsCard({ today: '2026-12-25', lifts: [{ exercise: { name: 'Squat', loadType: 'weighted' }, bests }, { exercise: { name: 'Pull-Up', loadType: 'bodyweight' }, bests: { ...bests, maxWeight: 0, maxWeightReps: 12, maxE1rm: 122.4 } }] });
  assert.deepEqual(both.table.rows, [{ name: 'Squat', mid: '116.7 kg', value: '100 kg × 5' }, { name: 'Pull-Up', mid: '', value: '12 reps' }]);
  assert.equal(recordsCard({ lifts: [], today: '2026-12-25' }), null);
});

test('muscles use recorded direct sets, most first', () => {
  const card = musclesCard({ rows: [{ label: 'Chest', sets: 9 }, { label: 'Back', sets: 12 }, { label: 'Abs', sets: 0 }], from: '2026-12-21', to: '2026-12-25', trainingDays: 3 });
  assert.deepEqual(card.headline, { value: '21', unit: 'sets', label: 'in the week' });
  assert.deepEqual(card.figure.rows, [{ label: 'Back', value: '12', share: 1 }, { label: 'Chest', value: '9', share: 0.75 }]);
  assert.equal(musclesCard({ rows: [{ label: 'Abs', sets: 0 }], from: '2026-12-21', to: '2026-12-25' }), null);
});

test('plans show sets and rep ranges, and the week shows its rest days', () => {
  const template = { name: 'Push', notes: 'PRIVATE', cardio: { required: true, minMinutes: 10, maxMinutes: 20 }, blocks: [{ sets: 4, repMin: 6, repMax: 10, notes: 'PRIVATE', slots: [{ options: ['1', '9'], selected: 0 }] }, { sets: 3, repMin: '30', repMax: '30', slots: [{ options: ['2'] }, { options: ['1'] }] }] };
  const card = planCard({ template, nameOf: (id) => ({ 1: { name: 'Bench Press' }, 2: { name: 'Plank', loadType: 'duration' } })[id], sets: 10, minutes: 55 });
  assert.deepEqual(card.table.rows, [{ name: 'Bench Press', mid: '4', value: '6–10' }, { name: 'Plank', mid: '3', value: '30 s', tag: 'Superset' }, { name: 'Bench Press', mid: '3', value: '30', tag: 'Superset' }]);
  assert.ok(!JSON.stringify(card).includes('PRIVATE'));
  assert.equal(planCard({ template: { blocks: [] }, nameOf: () => null }), null);
  const week = weekPlanCard({ week: { mon: 'a', thu: 'gone' }, templates: [{ _id: 'a', name: 'Push' }] });
  assert.equal(week.headline.value, '1');
  assert.deepEqual([week.table.rows[0].value, week.table.rows[3].value], ['Push', 'Rest']);
});

test('recovery shows sleep and the estimate, never the check-in answers', () => {
  const log = (dateKey, sleepHours) => ({ dateKey, sleepHours, soreness: 4, stress: 5, notes: 'PRIVATE', sorenessAreas: ['quads'] });
  const card = recoveryCard({ readiness: { score: 72, label: 'Train as planned' }, dateKey: '2026-12-24', logs: [log('2026-12-24', 7.5), log('2026-12-22', 6)], daysOff: 2 });
  assert.match(card.headline.label, /estimated/);
  assert.deepEqual(card.figure.values, [6, null, 7.5]);
  assert.deepEqual(labels(card), ['7.5 h Last sleep', '6.8 h Average sleep', '2 Days off this week']);
  assert.doesNotMatch(JSON.stringify(card), /PRIVATE|soreness|stress|quads/i);
  assert.equal(recoveryCard({ readiness: null, logs: [] }), null);
  const old = recoveryCard({ readiness: { score: 72, label: 'Train as planned' }, dateKey: '2026-12-24', logs: [log('2026-12-01', 6.6), log('2026-11-30', 7)] });
  assert.deepEqual(labels(old), ['6.8 h Average sleep'], 'a night from weeks ago is not the last sleep');
});
