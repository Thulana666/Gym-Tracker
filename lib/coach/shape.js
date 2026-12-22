// Turns stored records into small, readable facts for the coach. Pure, so it is unit tested.
import { strengthSeries, summarize } from '../calc/analytics.js';
import { CORE_MUSCLES, muscleDays, muscleOf, tally } from '../calc/muscles.js';
import { exerciseSessionStats, sessionTotals, workingParts } from '../calc/sets.js';
import { MUSCLE_LABEL } from '../constants.js';
import { diffDays, parseKey } from '../dates.js';
import { round } from '../units.js';

export const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(+parseKey(v)) && parseKey(v).toISOString().slice(0, 10) === v;

/** "60×10, 60×9", "BW×12" or "BW+10×8", in the athlete's unit. */
export function setsText(sets, loadType, w) {
  return (sets || [])
    .map((s) => {
      const load = Number(s.weightKg) || 0;
      return `${loadType === 'bodyweight' ? `BW${load ? `+${w(load)}` : ''}` : w(load)}×${s.reps}`;
    })
    .join(', ');
}

/** A workout without body weight or notes. Volume then counts only the weight that was added. */
export function trainingOnly({ bodyweightKg, notes, ...s }) {
  const entries = (s.entries || []).map(({ notes: note, ...e }) => e);
  return { ...s, entries, totals: sessionTotals({ entries }) };
}

const change = (before, now) => (before ? round(((now - before) / before) * 100, 1) : null);

/** Every exercise done in these sessions, most sets first. */
export function exercisesIn(sessions, w, muscle) {
  const seen = new Map();
  for (const s of sessions) for (const p of workingParts(s)) if (!muscle || p.exercise.primary === muscle) seen.set(p.exerciseId, p.exercise);
  return [...seen.entries()]
    .map(([id, x]) => {
      const points = strengthSeries(sessions, id);
      const best = points.reduce((a, p) => (!a || p.topWeight > a.topWeight || (p.topWeight === a.topWeight && p.topReps > a.topReps) ? p : a), null);
      const e1rm = Math.max(0, ...points.map((p) => p.e1rm || 0));
      return {
        id,
        exercise: x.name,
        muscle: MUSCLE_LABEL[x.primary] || x.primary,
        sessions: points.length,
        sets: points.reduce((a, p) => a + p.sets, 0),
        best_set: setsText([{ weightKg: best.topWeight, reps: best.topReps }], x.loadType, w),
        best_estimated_1rm: e1rm ? w(e1rm) : null,
      };
    })
    .sort((a, b) => b.sets - a.sets || a.exercise.localeCompare(b.exercise));
}

/** One period's totals. */
export function periodFacts({ sessions, from, to, plan, factors, muscle, w }) {
  const sum = summarize(sessions);
  const t = tally(muscleDays(sessions, factors), from, to);
  const muscles = CORE_MUSCLES.filter((m) => !muscle || m === muscle)
    .map((m) => ({ m, row: muscleOf(t, m) }))
    .filter(({ row }) => muscle || row.total > 0)
    .map(({ m, row }) => ({ muscle: MUSCLE_LABEL[m], direct_sets: row.direct, indirect_sets_estimate: round(row.indirect, 1), days_trained_directly: row.days }));
  return {
    from,
    to,
    days: diffDays(from, to) + 1,
    workouts: sum.sessions,
    working_sets: sum.workingSets,
    reps: sum.reps,
    volume: Math.round(w(sum.volumeKg)),
    minutes: Math.round(sum.durationSec / 60),
    records: sum.prs,
    planned_sessions: plan.planned,
    planned_and_done: plan.completed,
    planned_without_session: plan.missed,
    extra_sessions: plan.extra,
    muscles,
    exercises: exercisesIn(sessions, w, muscle),
  };
}

/** Percentage changes in the totals of two periods, only where the earlier one has data. */
export function changes(before, now) {
  const out = {};
  for (const k of ['workouts', 'working_sets', 'reps', 'volume', 'minutes']) if (before[k]) out[`${k}_change_pct`] = change(before[k], now[k]);
  return out;
}

/** Each exercise once, with the earlier period beside the current one. */
export function exercisePairs(before, now) {
  const brief = ({ sessions, sets, best_set, best_estimated_1rm }) => ({ sessions, sets, best_set, ...(best_estimated_1rm ? { estimated_1rm: best_estimated_1rm } : {}) });
  const old = new Map(before.map((x) => [x.id, x]));
  const seen = new Set(now.map((x) => x.id));
  return [
    ...now.map((x) => {
      const o = old.get(x.id);
      const pct = o?.best_estimated_1rm && x.best_estimated_1rm ? change(o.best_estimated_1rm, x.best_estimated_1rm) : null;
      return { exercise: x.exercise, muscle: x.muscle, now: brief(x), earlier: o ? brief(o) : 'not done', ...(pct == null ? {} : { estimated_1rm_change_pct: pct }) };
    }),
    ...before.filter((x) => !seen.has(x.id)).map((x) => ({ exercise: x.exercise, muscle: x.muscle, now: 'not done', earlier: brief(x) })),
  ];
}

/** One workout, exercise by exercise. */
export function workoutFacts(s, w, muscle) {
  const exercises = [];
  for (const e of s.entries || []) {
    for (const x of e.exercises || []) {
      if (muscle && x.primary !== muscle) continue;
      if (e.skipped) {
        exercises.push({ exercise: x.name, skipped: true });
        continue;
      }
      const st = exerciseSessionStats(s, x.exerciseId);
      if (!st) continue;
      exercises.push({ exercise: x.name, sets: setsText(st.topSets, x.loadType, w), ...(st.bestE1rm ? { estimated_1rm: w(st.bestE1rm) } : {}), ...(e.notes ? { note: e.notes.slice(0, 200) } : {}) });
    }
  }
  return {
    date: s.dateKey,
    session: s.templateName || 'Workout',
    minutes: Math.round((s.durationSec || 0) / 60),
    working_sets: s.totals?.workingSets ?? null,
    volume: s.totals?.volumeKg == null ? null : Math.round(w(s.totals.volumeKg)),
    records: s.prCount || 0,
    ...(s.notes ? { note: s.notes.slice(0, 300) } : {}),
    exercises,
  };
}

const words = (v) => v.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);

/**
 * The exercise the athlete means: an exact name, else the most-logged one containing every word.
 * `others` lists further matches so the coach can say which one it used.
 */
export function findExercise(name, library, stats) {
  const want = words(name);
  if (!want.length) return { match: null, others: [], similar: [] };
  const logged = new Map((stats || []).map((s) => [String(s.exerciseId), s.sessions || 0]));
  const count = (e) => logged.get(String(e._id)) || 0;
  const rank = (a, b) => count(b) - count(a) || a.name.length - b.name.length;
  const exact = library.filter((e) => words(e.name).join(' ') === want.join(' ') || String(e._id) === name);
  const has = (e) => {
    const own = words(e.name);
    return (t) => own.some((o) => o === t || (t.length > 2 && (o.startsWith(t) || `${o}s` === t)));
  };
  const all = library.filter((e) => want.every(has(e))).sort(rank);
  const match = exact.sort(rank)[0] || all[0] || null;
  if (match) return { match, others: all.filter((e) => e !== match).map((e) => ({ name: e.name, sessions: count(e) })).slice(0, 6), similar: [] };
  const similar = library.filter((e) => want.some(has(e))).sort(rank).slice(0, 8);
  return { match: null, others: [], similar: similar.map((e) => ({ name: e.name, sessions: count(e) })) };
}

const NUMBERS = 24000;

/** JSON for the model. A long result loses its oldest or last list items, never half a record. */
export function toText(data) {
  let copy = data;
  let text = JSON.stringify(copy);
  while (text.length > NUMBERS) {
    let longest = null;
    for (const [k, v] of Object.entries(copy)) if (Array.isArray(v) && v.length > 1 && (!longest || JSON.stringify(v).length > longest.size)) longest = { k, size: JSON.stringify(v).length };
    if (!longest) return `${text.slice(0, NUMBERS)} (cut: ask for a shorter period)`;
    const list = copy[longest.k];
    copy = { ...copy, [longest.k]: list.slice(0, Math.max(1, Math.floor(list.length / 2))), shortened: `Only part of "${longest.k}" is shown. Ask for a shorter period for the rest.` };
    text = JSON.stringify(copy);
  }
  return text;
}
