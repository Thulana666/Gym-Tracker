import { route, notFound } from '@/lib/api';
import { strengthSeries } from '@/lib/calc/analytics';
import { statToBests } from '@/lib/services/workouts';
import { rangeStart } from '@/lib/dates';
import { RANGES } from '@/lib/constants';
import Exercise from '@/models/Exercise';
import ExerciseStat from '@/models/ExerciseStat';
import WorkoutSession from '@/models/WorkoutSession';
import PersonalRecord from '@/models/PersonalRecord';

export const GET = route(async ({ user, params, url, today }) => {
  const exercise = await Exercise.findOne({ _id: params.id, user: user._id }).select('name primary loadType repMin repMax').lean();
  if (!exercise) throw notFound('Exercise');
  const range = RANGES.find((r) => r.key === url.searchParams.get('range')) || RANGES.find((r) => r.key === 'all');
  const from = rangeStart(today, range.days);
  const [sessions, prs, stat] = await Promise.all([
    WorkoutSession.find({ user: user._id, 'entries.exercises.exerciseId': exercise._id, dateKey: { $gte: from } })
      .sort({ startedAt: 1 })
      .select('dateKey startedAt bodyweightKg entries templateName')
      .lean(),
    PersonalRecord.find({ user: user._id, exerciseId: exercise._id }).sort({ dateKey: -1 }).lean(),
    ExerciseStat.findOne({ user: user._id, exerciseId: exercise._id }).lean(),
  ]);
  return { exercise, series: strengthSeries(sessions, exercise._id), prs, bests: statToBests(stat) };
});
