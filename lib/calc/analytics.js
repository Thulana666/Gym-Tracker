// Aggregations over stored sessions and logs. Everything here is computed from real data.
import { workingParts, exerciseSessionStats, sessionTotals } from './sets.js';
import { factorFor } from './muscles.js';
import { startOfWeek, startOfMonth, addDays, diffDays } from '../dates.js';
import { round } from '../units.js';
import { MUSCLE_KEYS } from '../constants.js';

/** Direct sets (primary muscle = 1) and indirect sets (each secondary = 0.5 unless the athlete set
 *  another factor for that exercise), reported separately. */
export function muscleVolume(sessions, factors) {
  const out = Object.fromEntries(MUSCLE_KEYS.filter((m) => m !== 'cardio').map((m) => [m, { direct: 0, indirect: 0, volumeKg: 0 }]));
  for (const s of sessions) {
    for (const p of workingParts(s)) {
      const prim = p.exercise.primary;
      if (out[prim]) {
        out[prim].direct += 1;
        out[prim].volumeKg += p.volume;
      }
      for (const sec of p.exercise.secondary || []) if (out[sec] && sec !== prim) out[sec].indirect += factorFor(factors, p.exerciseId, sec);
    }
  }
  for (const v of Object.values(out)) v.volumeKg = Math.round(v.volumeKg);
  return out;
}

export function summarize(sessions) {
  let workingSets = 0;
  let reps = 0;
  let volumeKg = 0;
  let durationSec = 0;
  let prs = 0;
  const muscles = new Set();
  for (const s of sessions) {
    prs += s.prCount || 0;
    const t = s.totals?.workingSets != null ? s.totals : sessionTotals(s);
    workingSets += t.workingSets || 0;
    reps += t.reps || 0;
    volumeKg += t.volumeKg || 0;
    durationSec += s.durationSec || 0;
    for (const e of s.entries || []) {
      if (e.skipped) continue;
      if ((e.sets || []).some((x) => x.completed && !x.isWarmup)) for (const ex of e.exercises || []) if (ex.primary) muscles.add(ex.primary);
    }
  }
  return { sessions: sessions.length, workingSets, reps, volumeKg: Math.round(volumeKg), durationSec, prs, muscles: [...muscles] };
}

/** Buckets sessions by week (Monday) or month. */
export function bucketSessions(sessions, by = 'week') {
  const map = new Map();
  for (const s of sessions) {
    const k = by === 'month' ? startOfMonth(s.dateKey) : startOfWeek(s.dateKey);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(s);
  }
  return map;
}

/** Fills every week/month between from and to so charts show gaps honestly. */
export function seriesByPeriod(sessions, fromKey, toKey, by = 'week') {
  const buckets = bucketSessions(sessions, by);
  const out = [];
  let k = by === 'month' ? startOfMonth(fromKey) : startOfWeek(fromKey);
  while (k <= toKey) {
    const list = buckets.get(k) || [];
    const sum = summarize(list);
    out.push({ period: k, ...sum });
    if (by === 'month') {
      const [y, m] = k.split('-').map(Number);
      const next = new Date(Date.UTC(y, m, 1));
      k = next.toISOString().slice(0, 10);
    } else k = addDays(k, 7);
  }
  return out;
}

export function strengthSeries(sessions, exerciseId) {
  const out = [];
  for (const s of sessions) {
    const st = exerciseSessionStats(s, exerciseId);
    if (!st) continue;
    out.push({
      dateKey: s.dateKey,
      sessionId: String(s._id || ''),
      topWeight: st.topWeight,
      topReps: st.topReps,
      e1rm: st.bestE1rm,
      volume: st.volume,
      sets: st.sets,
      reps: st.reps,
      topSets: st.topSets,
    });
  }
  return out;
}

/** Daily values (latest per day) + 7-day rolling average. */
export function dailyWithRolling(points, window = 7) {
  const byDay = new Map();
  for (const p of points) if (p.value != null) byDay.set(p.dateKey, p.value);
  const days = [...byDay.keys()].sort();
  return days.map((d) => {
    const from = addDays(d, -(window - 1));
    const vals = days.filter((x) => x >= from && x <= d).map((x) => byDay.get(x));
    return { dateKey: d, value: byDay.get(d), avg: round(vals.reduce((a, v) => a + v, 0) / vals.length, 2) };
  });
}

export function averageBy(points, by = 'week') {
  const map = new Map();
  for (const p of points) {
    const k = by === 'month' ? startOfMonth(p.dateKey) : startOfWeek(p.dateKey);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(p.value);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, vals]) => ({ period, avg: round(vals.reduce((a, v) => a + v, 0) / vals.length, 2), n: vals.length }));
}

/** Weekly consistency = completed sessions ÷ planned training days (capped at 100%). */
export function consistency(planned, completed) {
  if (!planned) return completed ? 100 : null;
  return Math.min(100, Math.round((completed / planned) * 100));
}

export function hoursSince(dateKeyA, todayKeyValue) {
  return diffDays(dateKeyA, todayKeyValue) * 24;
}
