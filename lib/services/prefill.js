import WorkoutSession from '@/models/WorkoutSession';
import ExerciseStat from '@/models/ExerciseStat';
import Recommendation from '@/models/Recommendation';
import BodyMeasurement from '@/models/BodyMeasurement';
import { exerciseSessionStats } from '@/lib/calc/sets';
import { statToBests } from './workouts';

/** The sets an exercise was performed with in one session (for "previous performance"). */
export function setsFor(session, exerciseId) {
  const id = String(exerciseId);
  for (const e of session.entries || []) {
    const idx = (e.exercises || []).findIndex((x) => String(x.exerciseId) === id);
    if (idx === -1 || e.skipped) continue;
    return (e.sets || [])
      .filter((s) => s.completed)
      .map((s) => ({
        isWarmup: !!s.isWarmup,
        stages: (s.parts?.[idx]?.stages || []).map((st) => ({ weightKg: st.weightKg, reps: st.reps })),
        rir: s.parts?.[idx]?.rir ?? null,
        rpe: s.parts?.[idx]?.rpe ?? null,
      }));
  }
  return [];
}

export async function latestBodyweight(userId) {
  const m = await BodyMeasurement.findOne({ user: userId, weightKg: { $ne: null } }).sort({ dateKey: -1, createdAt: -1 }).select('weightKg dateKey').lean();
  return m ? { weightKg: m.weightKg, dateKey: m.dateKey } : null;
}

/** Previous performance, bests, recent history and overload decisions for each exercise. */
export async function exercisePrefill(userId, ids) {
  const [stats, recs] = await Promise.all([
    ExerciseStat.find({ user: userId, exerciseId: { $in: ids } }).lean(),
    Recommendation.find({ user: userId, exerciseId: { $in: ids } }).sort({ decidedAt: -1 }).lean(),
  ]);
  const histories = await Promise.all(
    ids.map((id) =>
      // Sessions where it was skipped are left out, or skipping once would forget the weights.
      WorkoutSession.find({ user: userId, entries: { $elemMatch: { 'exercises.exerciseId': id, skipped: { $ne: true } } } })
        .sort({ startedAt: -1 })
        .limit(4)
        .select('dateKey startedAt bodyweightKg entries')
        .lean()
    )
  );
  const statBy = new Map(stats.map((s) => [String(s.exerciseId), s]));
  const out = {};
  ids.forEach((id, i) => {
    const sessions = histories[i].slice().reverse();
    const last = sessions.findLast((s) => setsFor(s, id).some((x) => !x.isWarmup)) || sessions[sessions.length - 1];
    out[id] = {
      last: last ? { sessionId: String(last._id), dateKey: last.dateKey, sets: setsFor(last, id) } : null,
      bests: statToBests(statBy.get(String(id))),
      history: sessions
        .map((s) => ({ sessionId: String(s._id), dateKey: s.dateKey, sets: exerciseSessionStats(s, id)?.topSets || [] }))
        .filter((h) => h.sets.length),
      decisions: recs
        .filter((r) => String(r.exerciseId) === String(id))
        .map((r) => ({ basedOnSessionId: String(r.basedOnSessionId), status: r.status, toWeightKg: r.toWeightKg })),
    };
  });
  return out;
}
