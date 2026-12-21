// Personal-record detection with validity rules:
//  - working sets only (completed, not warm-up); drop stages never count for weight/reps/e1RM
//  - the first time an exercise is performed is a baseline, not a PR
//  - rep PRs compare the exact same weight only
//  - e1RM PRs only from sets of ≤12 reps on externally loaded movements
//  - volume PRs only when no more sets were done than ever before
import { exerciseSessionStats } from './sets.js';
import { round } from '../units.js';

const EPS = 1e-6;

export function emptyBests() {
  return { hasHistory: false, maxWeight: 0, maxWeightReps: 0, maxE1rm: 0, maxVolume: 0, maxSets: 0, repBest: {}, sessions: 0 };
}

export function mergeStats(bests, st) {
  const b = { ...bests, repBest: { ...bests.repBest } };
  if (st.topWeight > b.maxWeight + EPS || (Math.abs(st.topWeight - b.maxWeight) < EPS && st.topReps > b.maxWeightReps)) {
    b.maxWeight = st.topWeight;
    b.maxWeightReps = st.topReps;
  }
  if (st.bestE1rm && st.bestE1rm > b.maxE1rm) b.maxE1rm = st.bestE1rm;
  if (st.volume > b.maxVolume) b.maxVolume = st.volume;
  if (st.sets > b.maxSets) b.maxSets = st.sets;
  for (const [k, r] of Object.entries(st.repsAtWeight)) b.repBest[k] = Math.max(b.repBest[k] || 0, r);
  b.hasHistory = true;
  b.sessions += 1;
  return b;
}

/** Compares one session's stats against prior bests. Returns PR events (may be empty). */
export function prsForStats(bests, st) {
  if (!bests.hasHistory) return [];
  const events = [];
  if (st.topWeight > bests.maxWeight + EPS) {
    events.push({ type: 'weight', value: st.topWeight, weightKg: st.topWeight, reps: st.topReps, previousValue: bests.maxWeight });
  }
  let repPr = null;
  for (const [k, r] of Object.entries(st.repsAtWeight)) {
    const prev = bests.repBest[k];
    if (prev != null && r > prev && (!repPr || Number(k) > repPr.weightKg)) {
      repPr = { type: 'reps', value: r, weightKg: Number(k), reps: r, previousValue: prev };
    }
  }
  if (repPr) events.push(repPr);
  if (st.bestE1rm && st.bestE1rm > bests.maxE1rm + 0.05 && bests.maxE1rm > 0) {
    events.push({
      type: 'e1rm',
      value: st.bestE1rm,
      weightKg: st.bestE1rmSet?.weightKg,
      reps: st.bestE1rmSet?.reps,
      previousValue: round(bests.maxE1rm, 1),
    });
  }
  if (st.volume > bests.maxVolume + 0.5 && st.sets <= bests.maxSets && bests.maxVolume > 0) {
    events.push({ type: 'volume', value: st.volume, previousValue: bests.maxVolume, reps: st.reps });
  }
  return events;
}

/** Rebuilds the PR timeline for one exercise from sessions sorted oldest → newest. */
export function computePRTimeline(sessions, exerciseId) {
  let bests = emptyBests();
  const events = [];
  for (const s of sessions) {
    const st = exerciseSessionStats(s, exerciseId);
    if (!st) continue;
    for (const e of prsForStats(bests, st)) {
      events.push({ ...e, exerciseId: String(exerciseId), exerciseName: st.name, sessionId: s._id, dateKey: s.dateKey });
    }
    bests = mergeStats(bests, st);
  }
  return { events, bests };
}

/** Live-workout preview: does this single completed set beat the bests so far? */
export function checkSetPR(bests, { weightKg, reps, loadType }) {
  if (!bests?.hasHistory || !(reps > 0)) return [];
  const w = Number(weightKg) || 0;
  const out = [];
  if (w > bests.maxWeight + EPS) out.push({ type: 'weight', value: w, reps });
  const prev = bests.repBest?.[w.toFixed(2)];
  if (prev != null && reps > prev) out.push({ type: 'reps', value: reps, weightKg: w });
  if (loadType === 'weighted' && reps <= 12 && w > 0 && bests.maxE1rm > 0) {
    const e = reps === 1 ? w : w * (1 + reps / 30);
    if (e > bests.maxE1rm + 0.05 && !out.length) out.push({ type: 'e1rm', value: round(e, 1) });
  }
  return out;
}

/** Applies a completed set to live bests so the same set does not trigger twice. */
export function bumpBests(bests, { weightKg, reps, loadType }) {
  const w = Number(weightKg) || 0;
  const b = { ...bests, repBest: { ...(bests.repBest || {}) } };
  if (w > b.maxWeight) {
    b.maxWeight = w;
    b.maxWeightReps = reps;
  }
  const k = w.toFixed(2);
  b.repBest[k] = Math.max(b.repBest[k] || 0, reps);
  if (loadType === 'weighted' && reps <= 12 && w > 0) {
    const e = reps === 1 ? w : w * (1 + reps / 30);
    if (e > b.maxE1rm) b.maxE1rm = e;
  }
  return b;
}

export const PR_LABEL = {
  weight: 'Heaviest weight',
  reps: 'Rep record',
  e1rm: 'Estimated 1RM',
  volume: 'Session volume',
};
