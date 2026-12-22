// The signed-in athlete's records, loaded at most once per answer. Every query is tied to the
// user id given here by the server; nothing the AI writes can change whose records are read.
import { getActiveProgram } from '@/lib/seed';
import { loadProfile } from '@/lib/services/account';
import { overridesMap, EXERCISE_SUMMARY } from '@/lib/services/program';
import { programOverload } from '@/lib/services/overload';
import { exerciseFactors } from '@/lib/services/muscles';
import { getReport } from '@/lib/services/insights';
import { kgToDisplay, round } from '@/lib/units';
import Exercise from '@/models/Exercise';
import ExerciseStat from '@/models/ExerciseStat';
import WorkoutSession from '@/models/WorkoutSession';
import { trainingOnly as withoutPrivate } from './shape';

/** With `trainingOnly`, body weight, check-ins and notes are left out of everything loaded here. */
export async function openRecords(userId, today, { trainingOnly = false } = {}) {
  const memo = new Map();
  const once = (key, load) => {
    if (!memo.has(key)) memo.set(key, Promise.resolve(load())); // a real promise: a database query cannot be awaited twice
    return memo.get(key);
  };
  const profile = await loadProfile(userId, today);
  const units = profile.units === 'lb' ? 'lb' : 'kg';
  const w = (kg) => (kg == null ? null : round(kgToDisplay(kg, units), 2));
  const clean = (sessions) => (trainingOnly ? sessions.map(withoutPrivate) : sessions);
  return {
    userId,
    today,
    profile,
    trainingOnly,
    clean,
    units,
    /** Stored kilograms → the athlete's unit, as a number and as text. */
    w,
    kg: (v) => (v == null ? '–' : `${w(v)} ${units}`),
    program: () => once('program', () => getActiveProgram(userId)),
    overrides: (from, to) => once(`overrides:${from}:${to}`, () => overridesMap(userId, from, to)),
    overload: () => once('overload', () => programOverload(userId, today)),
    factors: () => once('factors', () => exerciseFactors(userId)),
    report: () => once('report', () => getReport(userId, today, { trainingOnly })),
    library: () => once('library', () => Exercise.find({ user: userId }).select(`${EXERCISE_SUMMARY}${trainingOnly ? '' : ' notes'}`).sort({ name: 1 }).lean()),
    stats: () => once('stats', () => ExerciseStat.find({ user: userId }).sort({ sessions: -1 }).lean()),
    sessions: (from, to) =>
      once(`sessions:${from}:${to}`, () =>
        WorkoutSession.find({ user: userId, dateKey: { $gte: from, $lte: to } })
          .sort({ dateKey: 1, startedAt: 1 })
          .select('dateKey templateName durationSec bodyweightKg totals prCount notes entries')
          .lean()
          .then(clean)
      ),
  };
}
