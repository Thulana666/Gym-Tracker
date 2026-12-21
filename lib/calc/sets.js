// Set/volume maths shared by the live workout (client) and the API (server).
import { round } from '../units.js';

/** Epley estimated 1RM. Only meaningful for 1–15 reps; always presented as an estimate. */
export function epley(weightKg, reps) {
  if (!(weightKg > 0) || !(reps >= 1) || reps > 15) return null;
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30);
}

export function effectiveLoad(weightKg, loadType, bodyweightKg) {
  const w = Number(weightKg) || 0;
  if (loadType === 'bodyweight') return (Number(bodyweightKg) || 0) + w;
  return w;
}

/**
 * Flattens a session into its working parts: one item per exercise per completed,
 * non-warm-up set (a superset round yields one part per exercise).
 */
export function workingParts(session) {
  const out = [];
  for (const entry of session?.entries || []) {
    if (entry.skipped) continue;
    for (const set of entry.sets || []) {
      if (!set.completed || set.isWarmup) continue;
      (set.parts || []).forEach((part, i) => {
        const exercise = entry.exercises?.[i];
        if (!exercise || exercise.loadType === 'duration') return;
        const stages = (part.stages || []).filter((s) => s && Number(s.reps) > 0);
        if (!stages.length) return;
        let reps = 0;
        let volume = 0;
        for (const s of stages) {
          reps += Number(s.reps);
          volume += effectiveLoad(s.weightKg, exercise.loadType, session.bodyweightKg) * Number(s.reps);
        }
        out.push({
          entry,
          set,
          part,
          exercise,
          exerciseId: String(exercise.exerciseId),
          stages,
          top: { weightKg: Number(stages[0].weightKg) || 0, reps: Number(stages[0].reps) },
          reps,
          volume,
          isDrop: stages.length > 1,
        });
      });
    }
  }
  return out;
}

export function sessionTotals(session) {
  const parts = workingParts(session);
  const ids = new Set(parts.map((p) => p.exerciseId));
  return {
    workingSets: parts.length,
    reps: parts.reduce((a, p) => a + p.reps, 0),
    volumeKg: Math.round(parts.reduce((a, p) => a + p.volume, 0)),
    exercises: ids.size,
  };
}

/** Per-exercise statistics for one session (null if the exercise has no working sets). */
export function exerciseSessionStats(session, exerciseId) {
  const id = String(exerciseId);
  const parts = workingParts(session).filter((p) => p.exerciseId === id);
  if (!parts.length) return null;
  const loadType = parts[0].exercise.loadType;
  let topWeight = -1;
  let topReps = 0;
  let bestE1rm = null;
  let bestE1rmSet = null;
  let volume = 0;
  let reps = 0;
  const repsAtWeight = {};
  const topSets = [];
  for (const p of parts) {
    const { weightKg: w, reps: r } = p.top;
    volume += p.volume;
    reps += p.reps;
    topSets.push({ weightKg: w, reps: r });
    if (w > topWeight || (w === topWeight && r > topReps)) {
      topWeight = w;
      topReps = r;
    }
    const k = w.toFixed(2);
    repsAtWeight[k] = Math.max(repsAtWeight[k] || 0, r);
    if (loadType === 'weighted') {
      const e = epley(w, r);
      if (e != null && r <= 12 && (bestE1rm == null || e > bestE1rm)) {
        bestE1rm = e;
        bestE1rmSet = { weightKg: w, reps: r };
      }
    }
  }
  return {
    exerciseId: id,
    name: parts[0].exercise.name,
    loadType,
    sets: parts.length,
    topWeight: Math.max(0, topWeight),
    topReps,
    bestE1rm: bestE1rm == null ? null : round(bestE1rm, 1),
    bestE1rmSet,
    volume: Math.round(volume),
    reps,
    repsAtWeight,
    topSets,
  };
}
