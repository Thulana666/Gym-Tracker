// Training per muscle group. Direct sets are recorded data: the muscle is the exercise's main
// target. Indirect sets are an estimate: each helping muscle gets a share of the set (its factor).
import { workingParts } from './sets.js';
import { addDays, diffDays, startOfWeek } from '../dates.js';

export const DEFAULT_FACTOR = 0.5;
export const FACTORS = [0.25, 0.5, 0.75, 1];
/** Groups compared with each other for balance (traps and adductors are tracked, not compared). */
export const CORE_MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'];

/** Exercise documents → { exerciseId: { muscle: factor } }, only where the athlete set one. */
export function factorMap(exercises) {
  const out = {};
  for (const e of exercises || []) if (e.involvement?.length) out[String(e._id)] = Object.fromEntries(e.involvement.map((i) => [i.muscle, i.factor]));
  return out;
}

export function factorFor(factors, exerciseId, muscle) {
  return factors?.[String(exerciseId)]?.[muscle] ?? DEFAULT_FACTOR;
}

/**
 * Compact log of who trained what: `moves` lists each exercise once and `days` holds
 * [move index, working sets] pairs, so a year of training stays a few kilobytes.
 */
export function muscleDays(sessions, factors) {
  const moves = [];
  const seen = new Map();
  const days = new Map();
  for (const s of sessions || []) {
    for (const p of workingParts(s)) {
      const x = p.exercise;
      if (!x.primary || x.primary === 'cardio') continue;
      const indirect = [...new Set(x.secondary || [])]
        .filter((m) => m !== x.primary && m !== 'cardio')
        .map((m) => [m, factorFor(factors, p.exerciseId, m)])
        .filter(([, f]) => f > 0);
      const key = JSON.stringify([p.exerciseId, x.primary, indirect]);
      if (!seen.has(key)) {
        seen.set(key, moves.length);
        moves.push({ id: p.exerciseId, name: x.name, primary: x.primary, indirect });
      }
      const i = seen.get(key);
      if (!days.has(s.dateKey)) days.set(s.dateKey, new Map());
      const day = days.get(s.dateKey);
      day.set(i, (day.get(i) || 0) + 1);
    }
  }
  return {
    moves,
    days: [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dateKey, sets]) => ({ dateKey, sets: [...sets.entries()] })),
  };
}

const blank = () => ({ direct: 0, indirect: 0, total: 0, share: 0, days: 0, byDay: {}, moves: [] });

/** Sets per muscle between two days (inclusive). `days` counts days with direct work. */
export function tally(log, from, to) {
  const muscles = {};
  const at = (m) => (muscles[m] ||= blank());
  const add = (m, move, kind, sets, factor) => {
    const row = at(m);
    row[kind] += sets * factor;
    let mv = row.moves.find((x) => x.id === move.id && x.kind === kind && x.factor === factor);
    if (!mv) row.moves.push((mv = { id: move.id, name: move.name, kind, factor, sets: 0 }));
    mv.sets += sets;
  };
  for (const d of log?.days || []) {
    if (d.dateKey < from || d.dateKey > to) continue;
    for (const [i, sets] of d.sets) {
      const move = log.moves[i];
      add(move.primary, move, 'direct', sets, 1);
      const row = at(move.primary);
      row.byDay[d.dateKey] = (row.byDay[d.dateKey] || 0) + sets;
      for (const [m, f] of move.indirect) add(m, move, 'indirect', sets, f);
    }
  }
  let total = 0;
  for (const row of Object.values(muscles)) {
    row.total = row.direct + row.indirect;
    row.days = Object.keys(row.byDay).length;
    row.moves.sort((a, b) => b.sets * b.factor - a.sets * a.factor);
    total += row.total;
  }
  for (const row of Object.values(muscles)) row.share = total ? row.total / total : 0;
  return { total, muscles };
}

export const muscleOf = (t, m) => t.muscles[m] || blank();

/** One muscle week by week, empty weeks included so gaps stay visible. */
export function weeklyTrend(log, muscle, from, to) {
  const out = [];
  for (let k = startOfWeek(from); k <= to; k = addDays(k, 7)) {
    const row = muscleOf(tally(log, k, addDays(k, 6)), muscle);
    out.push({ period: k, direct: row.direct, indirect: row.indirect, days: row.days });
  }
  return out;
}

/** The week to compare with: the same weekdays of the week before, so a week in progress is not
 *  compared with a finished one. */
export function weekWindow(weekStart, today) {
  const end = addDays(weekStart, 6);
  const to = end > today ? today : end;
  return { from: weekStart, to, partial: end > today, prevFrom: addDays(weekStart, -7), prevTo: addDays(to, -7) };
}

const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/**
 * Which groups got relatively more or less work over the last four weeks, against the athlete's
 * own middle value. It describes the split; it does not say how much work is right.
 */
export function attention(log, today) {
  const first = log?.days?.[0]?.dateKey;
  const from = addDays(today, -27);
  const trained = (log?.days || []).filter((d) => d.dateKey >= from && d.dateKey <= today).length;
  if (!first || trained < 4 || diffDays(first, today) < 13) return { ready: false, trained, more: [], less: [] };
  const weeks = Math.min(28, diffDays(first, today) + 1) / 7;
  const t = tally(log, from, today);
  const rows = CORE_MUSCLES.map((m) => {
    const row = muscleOf(t, m);
    const last = log.days.findLast((d) => d.dateKey <= today && d.sets.some(([i]) => log.moves[i].primary === m));
    return { muscle: m, perWeek: row.total / weeks, directPerWeek: row.direct / weeks, daysSince: last ? diffDays(last.dateKey, today) : null };
  });
  const mid = median(rows.map((r) => r.perWeek));
  return {
    ready: true,
    trained,
    middle: mid,
    more: rows.filter((r) => mid > 0 && r.perWeek >= mid * 1.5).sort((a, b) => b.perWeek - a.perWeek),
    less: rows.filter((r) => r.perWeek <= mid * 0.5).sort((a, b) => a.perWeek - b.perWeek),
  };
}
