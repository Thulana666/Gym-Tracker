import { route, isObjectId } from '@/lib/api';
import { statToBests } from '@/lib/services/workouts';
import PersonalRecord from '@/models/PersonalRecord';
import ExerciseStat from '@/models/ExerciseStat';
import Exercise from '@/models/Exercise';
import { KEY_LIFTS } from '@/lib/constants';


export const GET = route(async ({ user, url }) => {
  const filter = { user: user._id };
  const exerciseId = url.searchParams.get('exerciseId');
  if (isObjectId(exerciseId)) filter.exerciseId = exerciseId;
  const [events, stats, keyEx] = await Promise.all([
    PersonalRecord.find(filter).sort({ dateKey: -1, createdAt: -1 }).limit(300).lean(),
    ExerciseStat.find({ user: user._id }).sort({ sessions: -1 }).lean(),
    Exercise.find({ user: user._id, key: { $in: KEY_LIFTS } }).select('_id key name primary loadType').lean(),
  ]);
  const statBy = new Map(stats.map((s) => [String(s.exerciseId), s]));
  const keyIds = new Set(keyEx.map((e) => String(e._id)));
  const otherIds = stats.map((s) => String(s.exerciseId)).filter((id) => !keyIds.has(id)).slice(0, 8);
  const others = await Exercise.find({ user: user._id, _id: { $in: otherIds } }).select('_id key name primary loadType').lean();
  const lifts = [...KEY_LIFTS.map((k) => keyEx.find((e) => e.key === k)).filter(Boolean), ...others].map((e) => ({
    exercise: e,
    bests: statToBests(statBy.get(String(e._id))),
    isKey: keyIds.has(String(e._id)),
  }));
  return { events, lifts };
});
