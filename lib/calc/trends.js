// How each exercise has moved over recent sessions, from logged sets only.
import { exerciseSessionStats, workingParts } from './sets.js';
import { round } from '../units.js';

export const MIN_SESSIONS = 3;
const RECENT = 6;
const CHANGE = 0.025; // about one rep at the same weight

/** Every exercise's sessions, oldest → newest. `sessions` must be sorted by date. */
export function exerciseHistories(sessions) {
  const map = new Map();
  for (const s of sessions) {
    for (const id of new Set(workingParts(s).map((p) => p.exerciseId))) {
      const st = exerciseSessionStats(s, id);
      if (!map.has(id)) map.set(id, { id, loadType: st.loadType, points: [] });
      const h = map.get(id);
      h.name = st.name;
      h.points.push({ dateKey: s.dateKey, bodyweightKg: s.bodyweightKg, topWeight: st.topWeight, topReps: st.topReps, e1rm: st.bestE1rm, topSets: st.topSets });
    }
  }
  return [...map.values()];
}

/**
 * One comparable number per session from weight and reps together. It is only used to compare an
 * exercise with itself and is never shown. Null when bodyweight work with changing added weight
 * has no bodyweight to add it to.
 */
function scores(points, loadType) {
  const weights = points.flatMap((p) => p.topSets.map((s) => s.weightKg));
  const flat = weights.every((w) => w === weights[0]);
  const body = loadType === 'bodyweight' ? points.findLast((p) => p.bodyweightKg)?.bodyweightKg : 0;
  if (!flat && body == null) return null;
  return points.map((p) => Math.max(...p.topSets.map((s) => (flat ? 1 : body + s.weightKg) * (1 + s.reps / 30))));
}

const mean = (l) => l.reduce((a, v) => a + v, 0) / l.length;

/**
 * improving / steady / declining over the last sessions (up to six), or 'new' below three.
 * Fewer reps right after adding weight is normal progression, so it never counts as declining.
 */
export function classify(history) {
  const points = history.points.slice(-RECENT);
  const base = { id: history.id, name: history.name, sessions: points.length, first: points[0], last: points[points.length - 1] };
  const s = points.length >= MIN_SESSIONS ? scores(points, history.loadType) : null;
  if (!s) return { ...base, status: 'new' };
  const half = Math.floor(s.length / 2);
  const change = mean(s.slice(-half)) / mean(s.slice(0, half)) - 1;
  const heavier = base.last.topWeight > base.first.topWeight;
  const n = s.length;
  const status = change >= CHANGE ? 'improving' : change <= -CHANGE && !heavier ? 'declining' : 'steady';
  return { ...base, status, change, heavier, fellTwice: n >= 3 && s[n - 1] < s[n - 2] && s[n - 2] < s[n - 3] && points[n - 1].topWeight <= points[n - 3].topWeight };
}

/** Estimated 1RM first → latest for weighted lifts, most trained first. */
export function strengthRows(histories, limit = 8) {
  return histories
    .filter((h) => h.loadType === 'weighted')
    .map((h) => ({ id: h.id, name: h.name, points: h.points.filter((p) => p.e1rm).map((p) => ({ dateKey: p.dateKey, value: p.e1rm })) }))
    .filter((h) => h.points.length >= 2)
    .sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((h) => {
      const from = h.points[0];
      const to = h.points[h.points.length - 1];
      return { ...h, from, to, diff: round(to.value - from.value, 1), pct: round(((to.value - from.value) / from.value) * 100, 1) };
    });
}
