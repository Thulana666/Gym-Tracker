// What each shared picture says. Every figure comes from the records on the screen it is shared from.
// Names, notes, check-in answers and goals the person did not log are left out, and body weight
// appears only where it is the subject or was switched on. A builder returns null when there is
// nothing to show, and the Share button is then left out.
//
// A card: { what, file, title, date, headline, plates, stats, figure, table, extra }
//   plates  how many pairs of plates sit on the bar behind the headline; without it there is no bar
//   figure  one drawing: line, columns, bars, calendar, photos or medal (see lib/client/drawCard.js)
//   extra   { part, label, description, on }: a part of the card the person can leave out
import { CARDIO_LABEL, MEAL_LABEL, PHOTO_LABEL, WEEKDAYS, WEEKDAY_LABEL } from '../constants.js';
import { addDays, diffDays, fmtDate, fmtDuration, rangeKeys, startOfWeek } from '../dates.js';
import { fmtNumber, fmtWeight, kgToDisplay, round } from '../units.js';
import { dailyWithRolling, summarize } from './analytics.js';
import { sessionTotals } from './sets.js';

const FULL = { day: 'numeric', month: 'short', year: 'numeric' };
const full = (key) => fmtDate(key, FULL);
const many = (n, one, more = `${one}s`) => (n === 1 ? one : more);
const signed = (v, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmtNumber(Math.abs(v), d)}`;
/** The first four that apply. */
const four = (stats) => stats.filter(Boolean).slice(0, 4);

/** "21 – 27 Dec 2026", with the month or year only repeated when it changes. */
function span(from, to) {
  if (from === to) return full(to);
  const start = from.slice(0, 7) === to.slice(0, 7) ? { day: 'numeric' } : from.slice(0, 4) === to.slice(0, 4) ? { day: 'numeric', month: 'short' } : FULL;
  return `${fmtDate(from, start)} – ${full(to)}`;
}

function bestText({ weightKg, reps }, loadType, units) {
  const amount = loadType === 'duration' ? `${reps} s` : reps;
  if (!(weightKg > 0)) return loadType === 'duration' ? amount : `${reps} ${many(reps, 'rep')}`;
  return `${loadType === 'bodyweight' ? '+' : ''}${fmtWeight(weightKg, units, units === 'lb' ? 1 : 2)} ${units} × ${amount}`;
}

/** One row per exercise with working sets, in the order they were done, with its heaviest set. */
function exerciseRows(session, prs) {
  const records = new Set(prs.map((p) => String(p.exerciseId)));
  const rows = new Map();
  for (const entry of session.entries || []) {
    if (entry.skipped) continue;
    for (const set of entry.sets || []) {
      if (set.isWarmup || set.completed === false) continue;
      entry.exercises.forEach((exercise, i) => {
        const top = set.parts?.[i]?.stages?.find((s) => s.reps > 0);
        if (!top) return;
        const id = String(exercise.exerciseId);
        const row = rows.get(id) || { name: exercise.name, loadType: exercise.loadType, sets: 0, top: null, record: records.has(id) };
        const now = { weightKg: Number(top.weightKg) || 0, reps: Number(top.reps) };
        row.sets += 1;
        if (!row.top || now.weightKg > row.top.weightKg || (now.weightKg === row.top.weightKg && now.reps > row.top.reps)) row.top = now;
        rows.set(id, row);
      });
    }
  }
  return [...rows.values()];
}

export function workoutCard({ session, totals = session.totals || sessionTotals(session), prs, units = 'kg' }) {
  prs = prs || [];
  const all = exerciseRows(session, prs);
  // Volume counts body weight for exercises like pull-ups. With nothing else in the workout,
  // volume ÷ reps would give the person's body weight away, so sets are the headline instead.
  const volume = all.some((r) => r.loadType === 'weighted') ? Math.round(kgToDisplay(totals.volumeKg || 0, units)) : 0;
  const sets = totals.workingSets || 0;
  const everySet = all.reduce((n, r) => n + r.sets, 0); // timed holds too, which working sets leave out
  const cardio = Math.round(session.cardio?.minutes || 0);
  if (!everySet && !cardio) return null;

  let headline = { value: fmtNumber(volume), unit: units, label: 'lifted in total' };
  if (!volume) headline = everySet ? { value: String(everySet), unit: many(everySet, 'set'), label: 'completed' } : { value: String(cardio), unit: 'min', label: 'of cardio' };

  const title = session.templateName || 'Workout';
  return {
    what: 'workout',
    file: [session.templateName, session.dateKey],
    title,
    date: fmtDate(session.dateKey, { weekday: 'short', ...FULL }),
    headline,
    plates: Math.max(1, all.length),
    stats: four([
      session.durationSec > 0 && { value: fmtDuration(session.durationSec), label: 'Time' },
      volume > 0 && sets > 0 && { value: fmtNumber(sets), label: many(sets, 'Working set') },
      totals.reps > 0 && { value: fmtNumber(totals.reps), label: 'Reps' },
      prs.length > 0 && { value: String(prs.length), label: many(prs.length, 'New record') },
      everySet > 0 && cardio > 0 && { value: `${cardio}m`, label: 'Cardio' },
      all.length > 0 && { value: String(all.length), label: many(all.length, 'Exercise') },
    ]),
    table: all.length
      ? {
          head: ['Exercise', 'Sets', 'Best set'],
          more: 'exercise',
          rows: all.map((r) => ({ name: r.name, mid: String(r.sets), value: bestText(r.top, r.loadType, units), ...(r.record && { tag: 'PR' }) })),
        }
      : undefined,
    extra: all.length ? { part: 'table', label: 'List the exercises', description: 'Your sets and best set for each one.', on: true } : undefined,
  };
}

/** A week or a calendar month. `days` have { dateKey, sessions }. Days without a workout are left plain, never called missed. */
export function periodCard({ days, view = 'week', today, cardioMinutes = 0, units = 'kg' }) {
  const month = view === 'month';
  if (!days?.length) return null;
  const from = days[0].dateKey;
  const to = days[days.length - 1].dateKey;
  const list = days.flatMap((d) => (d.sessions || []).map((s) => ({ ...s, dateKey: d.dateKey })));
  if (!list.length && !(cardioMinutes > 0)) return null;
  const sum = summarize(list);
  const volume = Math.round(kgToDisplay(sum.volumeKg, units));
  const pad = month ? (new Date(`${from}T12:00:00Z`).getUTCDay() + 6) % 7 : 0;
  const cells = [
    ...Array.from({ length: pad }, () => null),
    ...days.map((d) => ({ n: Number(d.dateKey.slice(8)), state: !d.sessions?.length ? 'none' : d.sessions.some((s) => s.prCount > 0) ? 'pr' : 'done' })),
  ];
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const cardio = cardioMinutes > 0 && { value: `${fmtNumber(cardioMinutes)}m`, label: 'Cardio' };
  return {
    what: month ? 'training month' : 'training week',
    file: [month ? 'month' : 'week', month ? from.slice(0, 7) : from],
    title: month ? fmtDate(from, { month: 'long', year: 'numeric' }) : 'Training week',
    date: span(from, month && today && today >= from && today < to ? today : to),
    headline: list.length ? { value: String(list.length), unit: many(list.length, 'workout'), label: 'completed' } : { value: fmtNumber(cardioMinutes), unit: 'min', label: 'of cardio' },
    plates: Math.max(1, list.length),
    stats: list.length
      ? four([
          volume > 0 && { value: `${fmtNumber(volume)} ${units}`, label: 'Volume' },
          sum.workingSets > 0 && { value: fmtNumber(sum.workingSets), label: many(sum.workingSets, 'Working set') },
          sum.durationSec > 0 && { value: fmtDuration(sum.durationSec), label: 'Time trained' },
          sum.prs > 0 && { value: String(sum.prs), label: many(sum.prs, 'New record') },
          cardio,
        ])
      : [],
    figure: { type: 'calendar', weeks },
    table:
      !month && list.length
        ? {
            head: ['Workout', 'Sets', 'Time'],
            more: 'workout',
            rows: list.map((s) => ({
              name: `${fmtDate(s.dateKey, { weekday: 'short' })} · ${s.templateName || 'Workout'}`,
              mid: String(s.totals?.workingSets || 0),
              value: fmtDuration(s.durationSec),
              ...(s.prCount > 0 && { tag: 'PR' }),
            })),
          }
        : undefined,
    extra: !month && list.length ? { part: 'table', label: 'List the workouts', description: 'The sets and time of each one.', on: true } : undefined,
  };
}

/** `points` are weigh-ins in kg, oldest first, with or without their 7-day average. */
export function weightCard({ points, targetKg, units = 'kg' }) {
  const pts = points?.some((p) => p.avg != null) ? points : dailyWithRolling(points || []);
  if (!pts.length) return null;
  const w = (kg) => round(kgToDisplay(kg, units), 1);
  const first = pts[0];
  const last = pts[pts.length - 1];
  const days = diffDays(first.dateKey, last.dateKey);
  return {
    what: 'body weight',
    file: ['body-weight', last.dateKey],
    title: 'Body weight',
    date: full(last.dateKey),
    headline: { value: fmtNumber(w(last.value), 1), unit: units, label: `weighed on ${fmtDate(last.dateKey, { day: 'numeric', month: 'long' })}` },
    stats: four([
      days > 0 && { value: `${signed(w(last.value - first.value))} ${units}`, label: `Since ${fmtDate(first.dateKey)}` },
      days > 0 && { value: `${fmtNumber(w(last.avg), 1)} ${units}`, label: '7-day average' },
      targetKg > 0 && { value: `${fmtNumber(w(targetKg), 1)} ${units}`, label: 'Target' },
    ]),
    figure:
      days > 0
        ? {
            type: 'line',
            caption: `7-day average in ${units}. Dots are weigh-ins.`,
            points: pts.map((p) => ({ x: diffDays(first.dateKey, p.dateKey), y: w(p.avg ?? p.value), dot: w(p.value) })),
            from: fmtDate(first.dateKey),
            to: fmtDate(last.dateKey),
          }
        : undefined,
  };
}

/** `rows`: { label, value, unit, change, dateKey, firstDate }, already in the person's units. */
export function measurementsCard({ rows }) {
  if (!rows?.length) return null;
  const changed = rows.some((r) => r.change != null);
  const latest = rows.map((r) => r.dateKey).sort().pop();
  return {
    what: 'measurements',
    file: ['measurements', latest],
    title: 'Measurements',
    date: full(latest),
    stats: [],
    table: {
      head: ['Measurement', changed ? 'Since first' : '', 'Latest'],
      more: 'measurement',
      rows: rows.map((r) => ({ name: r.label, mid: r.change == null ? '' : r.change === 0 ? 'same' : signed(r.change), value: `${fmtNumber(r.value, 1)} ${r.unit}` })),
    },
  };
}

/** One progress photo, or two with the older first. Body weight is off until the person switches it on. */
export function photosCard({ photos, units = 'kg' }) {
  const [a, b] = photos;
  const w = (p) => (p?.weightKg ? round(kgToDisplay(p.weightKg, units), 1) : null);
  const days = b ? diffDays(a.dateKey, b.dateKey) : 0;
  const pose = (p) => PHOTO_LABEL[p.category] || '';
  const change = b && a.weightKg && b.weightKg ? round(kgToDisplay(b.weightKg - a.weightKg, units), 1) : null;
  const stats = b
    ? four([
        w(a) && { value: `${fmtNumber(w(a), 1)} ${units}`, label: 'Before' },
        w(b) && { value: `${fmtNumber(w(b), 1)} ${units}`, label: 'After' },
        change != null && { value: `${signed(change)} ${units}`, label: 'Change' },
      ])
    : four([w(a) && { value: `${fmtNumber(w(a), 1)} ${units}`, label: 'Body weight' }]);
  return {
    what: b ? 'before and after' : 'photo',
    file: ['progress', (b || a).dateKey],
    title: b ? (days > 0 ? `${days} ${many(days, 'day')}` : 'Progress') : full(a.dateKey),
    date: b && a.category !== b.category ? '' : pose(a),
    stats,
    figure: {
      type: 'photos',
      items: b
        ? [
            { src: `/api/photos/${a._id}`, label: 'Before', note: full(a.dateKey) },
            { src: `/api/photos/${b._id}`, label: 'After', note: full(b.dateKey) },
          ]
        : [{ src: `/api/photos/${a._id}` }],
    },
    extra: stats.length ? { part: 'stats', label: 'Show body weight', description: 'The weight saved with the photo.', on: false } : undefined,
  };
}

const MACROS = [
  ['protein', 'proteinG', 'Protein'],
  ['carbs', 'carbsG', 'Carbs'],
  ['fat', 'fatG', 'Fat'],
  ['fibre', 'fibreG', 'Fibre'],
];
const grams = (v) => `${fmtNumber(v)} g`;

export function nutritionDayCard({ dateKey, totals, targets = {}, foods = [] }) {
  const water = (totals.waterMl || 0) / 1000;
  if (!foods.length && !(water > 0)) return null;
  const bars = MACROS.map(([key, target, label]) => {
    const v = totals[key] || 0;
    const goal = targets[target] || 0;
    return foods.length > 0 && (v > 0 || goal > 0) && { label, value: goal ? `${fmtNumber(v)} / ${grams(goal)}` : grams(v), share: goal ? v / goal : null };
  });
  const waterGoal = (targets.waterMl || 0) / 1000;
  if (foods.length && water > 0) bars.push({ label: 'Water', value: waterGoal ? `${fmtNumber(water, 2)} / ${fmtNumber(waterGoal, 1)} L` : `${fmtNumber(water, 2)} L`, share: waterGoal ? water / waterGoal : null });
  const shown = bars.filter(Boolean);
  // Without any target there is nothing to fill a bar towards, so the amounts are plain figures.
  const plain = !shown.some((r) => r.share != null);
  return {
    what: 'nutrition',
    file: ['nutrition', dateKey],
    title: 'Nutrition',
    date: fmtDate(dateKey, { weekday: 'short', ...FULL }),
    headline: foods.length
      ? { value: fmtNumber(totals.kcal), unit: 'kcal', label: targets.calories > 0 ? `of a ${fmtNumber(targets.calories)} kcal target` : 'eaten' }
      : { value: fmtNumber(water, 2), unit: 'L', label: waterGoal ? `of a ${fmtNumber(waterGoal, 1)} L water target` : 'of water' },
    stats: plain ? shown.slice(0, 4).map((r) => ({ value: r.value, label: r.label })) : [],
    figure: plain ? undefined : { type: 'bars', rows: shown },
    table: foods.length
      ? {
          head: ['Food', 'Amount', 'kcal'],
          more: 'food',
          rows: foods.map((f) => ({ name: f.name, mid: f.grams ? grams(f.grams) : '', value: fmtNumber(f.kcal) })),
        }
      : undefined,
    extra: foods.length ? { part: 'table', label: 'List the foods', description: 'Everything you logged that day.', on: false } : undefined,
  };
}

/** `data` is the answer of /api/nutrition/summary. Averages use logged days only, as on the page. */
export function nutritionTrendCard(data) {
  const days = data?.series || [];
  if (!data?.daysLogged) return null;
  const t = data.targets || {};
  const from = days[0].dateKey;
  const to = days[days.length - 1].dateKey;
  return {
    what: 'nutrition',
    file: ['nutrition', from, to],
    title: 'Nutrition',
    date: span(from, to),
    headline: { value: fmtNumber(data.avgKcal), unit: 'kcal', label: 'a day on average' },
    stats: four([
      { value: grams(data.avgProtein), label: 'Average protein' },
      { value: String(data.daysLogged), label: many(data.daysLogged, 'Day logged', 'Days logged') },
      data.proteinHitDays > 0 && { value: `${data.proteinHitDays} ${many(data.proteinHitDays, 'day')}`, label: 'Protein target hit' },
    ]),
    figure: {
      type: 'columns',
      caption: 'Calories each day',
      values: days.map((d) => (d.logged ? d.kcal : null)),
      line: t.calories > 0 ? { value: t.calories, label: `Target ${fmtNumber(t.calories)}` } : undefined,
      from: fmtDate(from),
      to: fmtDate(to),
    },
  };
}

/** `meals`: { meal, name, kcal } in the order of the day; `totals` adds them up. */
export function mealPlanCard({ day, meals, totals }) {
  if (!meals?.length) return null;
  return {
    what: `${WEEKDAY_LABEL[day]}’s meals`,
    file: ['meal-plan', day],
    title: `${WEEKDAY_LABEL[day]}’s meals`,
    date: 'Meal plan',
    headline: { value: fmtNumber(totals.kcal), unit: 'kcal', label: 'planned for the day' },
    stats: MACROS.slice(0, 3).map(([key, , label]) => ({ value: grams(totals[key] || 0), label })),
    table: { head: ['Meal', '', 'kcal'], more: 'meal', rows: meals.map((m) => ({ name: m.name, mid: MEAL_LABEL[m.meal] || '', value: fmtNumber(m.kcal) })) },
  };
}

/** `weeks`: { period, minutes, sessions } for each week up to this one, oldest first. */
export function cardioCard({ weeks, today }) {
  const total = (weeks || []).reduce((n, w) => n + (w.minutes || 0), 0);
  if (!total) return null;
  const now = weeks.find((w) => w.period === startOfWeek(today)) || { minutes: 0, sessions: 0 };
  const inWeeks = `In ${weeks.length} ${many(weeks.length, 'week')}`;
  return {
    what: 'cardio',
    file: ['cardio', today],
    title: 'Cardio',
    date: full(today),
    headline: now.minutes > 0 ? { value: fmtNumber(now.minutes), unit: 'min', label: 'this week' } : { value: fmtNumber(total), unit: 'min', label: inWeeks.replace('In', 'in') },
    stats: four([
      now.sessions > 0 && { value: String(now.sessions), label: many(now.sessions, 'Session this week', 'Sessions this week') },
      now.minutes > 0 && weeks.length > 1 && { value: `${fmtNumber(total)} min`, label: inWeeks },
      weeks.length > 1 && { value: `${fmtNumber(total / weeks.length)} min`, label: 'A week on average' },
    ]),
    figure: weeks.length > 1 ? { type: 'columns', caption: 'Minutes each week', values: weeks.map((w) => w.minutes || 0), from: `Week of ${fmtDate(weeks[0].period)}`, to: 'This week' } : undefined,
  };
}

/** Heart rate and notes stay out. */
export function cardioSessionCard(c) {
  if (!(c?.minutes > 0)) return null;
  return {
    what: 'cardio session',
    file: [CARDIO_LABEL[c.type], c.dateKey],
    title: CARDIO_LABEL[c.type] || 'Cardio',
    date: fmtDate(c.dateKey, { weekday: 'short', ...FULL }),
    headline: { value: fmtNumber(c.minutes), unit: 'min', label: 'of cardio' },
    stats: four([
      c.distanceKm > 0 && { value: `${fmtNumber(c.distanceKm, 2)} km`, label: 'Distance' },
      c.speedKmh > 0 && { value: `${fmtNumber(c.speedKmh, 1)} km/h`, label: 'Speed' },
      c.inclinePct > 0 && { value: `${fmtNumber(c.inclinePct, 1)}%`, label: 'Incline' },
      c.calories > 0 && { value: fmtNumber(c.calories), label: 'kcal (machine)' },
    ]),
  };
}

const TIER = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };
const localKey = (iso) => new Date(iso).toLocaleDateString('en-CA');

export function achievementsCard({ achievements, streaks, totals, units = 'kg', today }) {
  const earned = achievements.filter((a) => a.unlockedAt).sort((a, b) => new Date(b.unlockedAt) - new Date(a.unlockedAt));
  if (!earned.length) return null;
  const streak = streaks.current;
  const badges = { value: String(earned.length), unit: many(earned.length, 'badge'), label: 'earned' };
  return {
    what: 'achievements',
    file: ['achievements', today],
    title: 'Achievements',
    date: full(today),
    headline: streak > 1 ? { value: String(streak), unit: 'weeks', label: 'in a row with 3+ workouts' } : badges,
    plates: streak > 1 ? streak : earned.length,
    stats: four([
      totals.workouts > 0 && { value: fmtNumber(totals.workouts), label: many(totals.workouts, 'Workout') },
      totals.prs > 0 && { value: fmtNumber(totals.prs), label: many(totals.prs, 'Record') },
      totals.volume > 0 && { value: `${fmtNumber(kgToDisplay(totals.volume, units))} ${units}`, label: 'Lifted in total' },
      streak > 1 && { value: badges.value, label: many(earned.length, 'Badge') },
    ]),
    table: { head: ['Badge', '', 'Earned'], more: 'badge', rows: earned.map((a) => ({ name: a.title, mid: TIER[a.tier], value: full(localKey(a.unlockedAt)) })) },
    extra: { part: 'table', label: 'List the badges', description: 'Newest first.', on: true },
  };
}

export function badgeCard(a) {
  if (!a?.unlockedAt) return null;
  return {
    what: 'badge',
    file: ['badge', a.key],
    title: a.title,
    date: full(localKey(a.unlockedAt)),
    stats: [],
    figure: { type: 'medal', tier: a.tier, label: `${TIER[a.tier]} badge`, detail: a.detail },
  };
}

/** `periods`: { volumeKg } for each week or month in the range, oldest first. */
export function overviewCard({ summary: s, periods, byMonth, from, today, units = 'kg' }) {
  if (!s?.sessions) return null;
  const volume = (kg) => Math.round(kgToDisplay(kg || 0, units));
  return {
    what: 'progress',
    file: ['progress', from, today],
    title: 'Training progress',
    date: span(from, today),
    headline: { value: fmtNumber(s.sessions), unit: many(s.sessions, 'workout'), label: `${s.perWeek} a week on average` },
    plates: s.sessions,
    stats: four([
      s.volumeKg > 0 && { value: `${fmtNumber(volume(s.volumeKg))} ${units}`, label: 'Volume' },
      s.workingSets > 0 && { value: fmtNumber(s.workingSets), label: many(s.workingSets, 'Working set') },
      s.avgDurationSec > 0 && { value: fmtDuration(s.avgDurationSec), label: 'Average workout' },
      s.prs > 0 && { value: fmtNumber(s.prs), label: many(s.prs, 'Record') },
    ]),
    figure:
      periods.length > 1 && s.volumeKg > 0
        ? {
            type: 'columns',
            caption: `Volume each ${byMonth ? 'month' : 'week'}, ${units}`,
            values: periods.map((p) => volume(p.volumeKg)),
            from: byMonth ? fmtDate(periods[0].period, { month: 'short', year: 'numeric' }) : `Week of ${fmtDate(periods[0].period)}`,
            to: byMonth ? 'This month' : 'This week',
          }
        : undefined,
  };
}

/** `bests` in kg. `series` is the exercise's sessions in the chosen range, oldest first. */
export function exerciseCard({ exercise, bests, series = [], units = 'kg' }) {
  if (!bests?.hasHistory && !bests?.sessions) return null;
  const { loadType } = exercise;
  const weighted = loadType === 'weighted';
  const reps = bests.maxWeightReps || 0;
  let headline;
  if (bests.maxWeight > 0) headline = { value: `${weighted ? '' : '+'}${fmtWeight(bests.maxWeight, units, units === 'lb' ? 1 : 2)}`, unit: units, label: `× ${reps}${loadType === 'duration' ? ' s' : ''}, heaviest set` };
  else if (reps > 0) headline = { value: String(reps), unit: loadType === 'duration' ? 's' : many(reps, 'rep'), label: 'best set' };
  else return null;
  const y = (p) => (weighted ? round(kgToDisplay(p.topWeight || 0, units), 1) : p.topReps);
  const pts = series.filter((p) => y(p) > 0);
  const first = pts[0]?.dateKey;
  const last = pts[pts.length - 1]?.dateKey;
  return {
    what: 'exercise',
    file: [exercise.name, bests.lastDateKey],
    title: exercise.name,
    date: full(bests.lastDateKey),
    headline,
    plates: bests.sessions,
    // Volume of a bodyweight move includes body weight, so it is shown for weighted ones only.
    stats: four([
      weighted && bests.maxE1rm > 0 && { value: `${fmtWeight(bests.maxE1rm, units)} ${units}`, label: 'Estimated 1RM' },
      weighted && bests.maxVolume > 0 && { value: `${fmtNumber(kgToDisplay(bests.maxVolume, units))} ${units}`, label: 'Best session volume' },
      { value: fmtNumber(bests.sessions), label: many(bests.sessions, 'Session') },
    ]),
    figure:
      first !== last
        ? {
            type: 'line',
            caption: weighted ? `Top set each session, ${units}` : loadType === 'duration' ? 'Best set each session, seconds' : 'Best reps each session',
            points: pts.map((p) => ({ x: diffDays(first, p.dateKey), y: y(p) })),
            from: fmtDate(first),
            to: fmtDate(last),
          }
        : undefined,
  };
}

/** `lifts`: { exercise, bests } in the order of the page. */
export function recordsCard({ lifts, today, units = 'kg' }) {
  const list = (lifts || []).filter((l) => l.bests.hasHistory && (l.bests.maxWeight > 0 || l.bests.maxWeightReps > 0));
  if (!list.length) return null;
  const top = list.filter((l) => l.exercise.loadType === 'weighted' && l.bests.maxWeight > 0).sort((a, b) => b.bests.maxWeight - a.bests.maxWeight)[0];
  const e1rm = (l) => (l.exercise.loadType === 'weighted' && l.bests.maxE1rm > 0 ? `${fmtWeight(l.bests.maxE1rm, units)} ${units}` : '');
  return {
    what: 'best lifts',
    file: ['best-lifts', today],
    title: 'Best lifts',
    date: full(today),
    headline: top && { value: fmtWeight(top.bests.maxWeight, units, units === 'lb' ? 1 : 2), unit: units, label: `${top.exercise.name} × ${top.bests.maxWeightReps}` },
    plates: list.length,
    stats: [],
    table: {
      head: ['Exercise', list.some(e1rm) ? 'Est. 1RM' : '', 'Heaviest set'],
      more: 'exercise',
      rows: list.map((l) => ({ name: l.exercise.name, mid: e1rm(l), value: bestText({ weightKg: l.bests.maxWeight, reps: l.bests.maxWeightReps }, l.exercise.loadType, units) })),
    },
  };
}

const MUSCLES_SHOWN = 10;
/** `rows`: { label, sets }, direct working sets only: the indirect ones are an estimate. An average brings its own `total`, so rounded rows are not added up. */
export function musclesCard({ rows, from, to, average, total: exact, trainingDays }) {
  const list = rows.filter((r) => r.sets > 0).sort((a, b) => b.sets - a.sets);
  if (!list.length) return null;
  const total = round(exact ?? list.reduce((n, r) => n + r.sets, 0), 1);
  const text = (v) => fmtNumber(v, 1);
  return {
    what: 'muscle sets',
    file: ['muscles', from, to],
    title: 'Sets per muscle',
    date: span(from, to),
    headline: { value: text(total), unit: many(total, 'set'), label: average ? 'a week on average' : 'in the week' },
    stats: four([
      { value: String(list.length), label: many(list.length, 'Muscle group') },
      trainingDays > 0 && { value: String(trainingDays), label: many(trainingDays, 'Training day') },
      { value: list[0].label, label: 'Most sets' },
    ]),
    figure: {
      type: 'bars',
      caption: `${list.length > MUSCLES_SHOWN ? `Top ${MUSCLES_SHOWN}, direct` : 'Direct'} sets${average ? ' a week' : ''}`,
      rows: list.slice(0, MUSCLES_SHOWN).map((r) => ({ label: r.label, value: text(r.sets), share: r.sets / list[0].sets })),
    },
  };
}

/** One session of the plan. `nameOf` turns an exercise id into { name, loadType }. */
export function planCard({ template: t, nameOf, sets, minutes }) {
  const rows = (t?.blocks || []).flatMap((b) =>
    b.slots.map((s) => {
      const ex = nameOf(String(s.options[s.selected || 0]));
      const range = Number(b.repMin) === Number(b.repMax) ? b.repMin : `${b.repMin}–${b.repMax}`;
      return ex && { name: ex.name, mid: String(b.sets), value: ex.loadType === 'duration' ? `${range} s` : String(range), ...(b.slots.length > 1 && { tag: 'Superset' }) };
    })
  ).filter(Boolean);
  if (!rows.length) return null;
  return {
    what: 'session plan',
    file: ['plan', t.name],
    title: t.name,
    date: 'Workout plan',
    headline: { value: String(rows.length), unit: many(rows.length, 'exercise'), label: `about ${minutes} minutes` },
    plates: rows.length,
    stats: four([{ value: String(sets), label: many(sets, 'Working set') }, t.cardio?.required && { value: `${t.cardio.minMinutes}–${t.cardio.maxMinutes} min`, label: 'Cardio after' }]),
    table: { head: ['Exercise', 'Sets', 'Reps'], more: 'exercise', rows },
  };
}

/** `week` maps weekdays to template ids. */
export function weekPlanCard({ week, templates }) {
  const names = new Map(templates.map((t) => [String(t._id), t.name]));
  const rows = WEEKDAYS.map((d) => ({ name: WEEKDAY_LABEL[d], value: names.get(String(week?.[d] || '')) }));
  const days = rows.filter((r) => r.value).length;
  if (!days) return null;
  return {
    what: 'weekly plan',
    file: ['weekly-plan'],
    title: 'Weekly plan',
    date: 'Workout plan',
    headline: { value: String(days), unit: many(days, 'day'), label: 'of training a week' },
    plates: days,
    stats: [],
    table: { head: ['Day', '', 'Session'], more: 'day', rows: rows.map((r) => ({ ...r, value: r.value || 'Rest', quiet: !r.value })) },
  };
}

/** Sleep and the readiness estimate only: soreness, stress, mood and notes stay out. */
export function recoveryCard({ readiness, dateKey, logs = [], lastSleep, daysOff, daysOffLabel = 'Days off this week' }) {
  const nights = logs.filter((l) => l.sleepHours != null).map((l) => ({ dateKey: l.dateKey, h: l.sleepHours })).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  // Beside a check-in, only sleep from about that day is its "last sleep".
  const newest = nights[nights.length - 1];
  const last = newest && (!dateKey || newest.dateKey >= addDays(dateKey, -1)) ? newest.h : lastSleep;
  if (!readiness && last == null) return null;
  const hours = (h) => `${fmtNumber(h, 1)} h`;
  const from = nights[0]?.dateKey;
  const to = nights[nights.length - 1]?.dateKey;
  const byDay = new Map(nights.map((n) => [n.dateKey, n.h]));
  const average = nights.length > 1 ? nights.reduce((n, x) => n + x.h, 0) / nights.length : null;
  return {
    what: 'recovery',
    file: ['recovery', dateKey || to],
    title: 'Recovery',
    date: full(dateKey || to),
    headline: readiness ? { value: String(readiness.score), unit: '/ 100', label: 'readiness, estimated from my check-in' } : { value: fmtNumber(last, 1), unit: 'h', label: 'of sleep' },
    stats: four([
      readiness && last != null && { value: hours(last), label: 'Last sleep' },
      average != null && { value: hours(average), label: 'Average sleep' },
      daysOff > 0 && { value: String(daysOff), label: daysOffLabel },
    ]),
    figure:
      nights.length > 1
        ? { type: 'columns', caption: 'Hours of sleep', values: rangeKeys(from, to).map((d) => byDay.get(d) ?? null), from: fmtDate(from), to: fmtDate(to) }
        : undefined,
  };
}
