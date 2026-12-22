// Compares two performances of one exercise set by set. Weights stay in kg.
import { exerciseSessionStats } from './sets.js';
import { round } from '../units.js';

/** Stats for bare sets ([{ stages: [{ weightKg, reps }] }]), with the same rules as saved sessions. */
export function statsOfSets(sets, loadType = 'weighted', bodyweightKg) {
  return exerciseSessionStats(
    {
      bodyweightKg,
      entries: [{ exercises: [{ exerciseId: 'x', loadType }], sets: (sets || []).map((s) => ({ completed: true, isWarmup: !!s.isWarmup, parts: [{ stages: s.stages }] })) }],
    },
    'x'
  );
}

function metric(before, now, d = 1) {
  if (before == null || now == null) return null;
  const diff = round(now - before, 2);
  return { before, now, diff, pct: before > 0 ? round((diff / before) * 100, d) : null };
}

const value = (st, k) => (k === 'e1rm' ? st.e1rm ?? st.bestE1rm ?? null : st[k] ?? null);

/**
 * `before` and `now` are exerciseSessionStats or strengthSeries points.
 * Heavier counts as up even when reps drop, because that is how weight progresses.
 */
export function compareStats(before, now) {
  const a = before?.topSets || [];
  const b = now?.topSets || [];
  const rows = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => {
    const x = a[i] || null;
    const y = b[i] || null;
    if (!x || !y) return { before: x, now: y, weight: null, reps: null, dir: 0 };
    const weight = round(y.weightKg - x.weightKg, 3);
    const reps = y.reps - x.reps;
    return { before: x, now: y, weight, reps, dir: Math.sign(weight || reps) };
  });
  if (!before || !now) return { rows, metrics: {} };
  return {
    rows,
    sameSets: a.length === b.length,
    metrics: {
      topWeight: metric(before.topWeight, now.topWeight),
      reps: metric(before.reps, now.reps),
      volume: metric(before.volume, now.volume),
      e1rm: metric(value(before, 'e1rm'), value(now, 'e1rm')),
    },
  };
}
