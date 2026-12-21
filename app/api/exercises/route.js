import { route, readJson, parse } from '@/lib/api';
import { exerciseSchema } from '@/lib/validators';
import { EXERCISE_SUMMARY } from '@/lib/services/program';
import Exercise from '@/models/Exercise';
import ExerciseStat from '@/models/ExerciseStat';

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const GET = route(async ({ user, url }) => {
  const q = (url.searchParams.get('q') || '').trim().slice(0, 60);
  const muscle = url.searchParams.get('muscle');
  const equipment = url.searchParams.get('equipment');
  const filter = { user: user._id, archived: url.searchParams.get('archived') === '1' };
  if (q) filter.name = { $regex: escape(q), $options: 'i' };
  if (muscle) filter.$or = [{ primary: muscle }, { secondary: muscle }];
  if (equipment) filter.equipment = equipment;
  if (url.searchParams.get('favorites') === '1') filter.favorite = true;
  const [exercises, stats] = await Promise.all([
    Exercise.find(filter).select(`${EXERCISE_SUMMARY} difficulty`).sort({ favorite: -1, name: 1 }).lean(),
    ExerciseStat.find({ user: user._id }).select('exerciseId sessions lastDateKey maxWeight maxE1rm').lean(),
  ]);
  const byId = new Map(stats.map((s) => [String(s.exerciseId), s]));
  return { exercises: exercises.map((e) => ({ ...e, stat: byId.get(String(e._id)) || null })) };
});

export const POST = route(async ({ req, user }) => {
  const body = parse(exerciseSchema, await readJson(req));
  const slug = body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'exercise';
  const key = `custom-${slug}-${Math.random().toString(36).slice(2, 7)}`;
  const exercise = await Exercise.create({ ...body, user: user._id, key, isCustom: true });
  return { exercise: exercise.toObject() };
});
