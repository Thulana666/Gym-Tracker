import { route, readJson, parse, notFound } from '@/lib/api';
import { exerciseUpdateSchema } from '@/lib/validators';
import { deleteImage } from '@/lib/files';
import { HttpError } from '@/lib/errors';
import { EXERCISE_SUMMARY } from '@/lib/services/program';
import { statToBests } from '@/lib/services/workouts';
import Exercise from '@/models/Exercise';
import ExerciseStat from '@/models/ExerciseStat';
import Program from '@/models/Program';

export const GET = route(async ({ user, params }) => {
  const exercise = await Exercise.findOne({ _id: params.id, user: user._id }).lean();
  if (!exercise) throw notFound('Exercise');
  // Alternatives: explicitly listed ones, then same primary muscle with different equipment.
  const listed = await Exercise.find({ user: user._id, key: { $in: exercise.alternatives || [] }, archived: false }).select(EXERCISE_SUMMARY).lean();
  const similar = await Exercise.find({
    user: user._id,
    primary: exercise.primary,
    _id: { $ne: exercise._id },
    archived: false,
    key: { $nin: exercise.alternatives || [] },
  })
    .select(EXERCISE_SUMMARY)
    .limit(16)
    .lean();
  const variations = await Exercise.find({ user: user._id, parentKey: exercise.key, archived: false }).select(EXERCISE_SUMMARY).lean();
  const stat = await ExerciseStat.findOne({ user: user._id, exerciseId: exercise._id }).lean();
  const inProgram = await Program.exists({ user: user._id, isActive: true, 'templates.blocks.slots.options': exercise._id });
  return { exercise, alternatives: listed, similar, variations, bests: statToBests(stat), inProgram: !!inProgram };
});

export const PUT = route(async ({ req, user, params }) => {
  const body = parse(exerciseUpdateSchema, await readJson(req));
  const current = await Exercise.findOne({ _id: params.id, user: user._id }).lean();
  if (!current) throw notFound('Exercise');
  if ('imageFileId' in body && current.imageFileId && String(current.imageFileId) !== String(body.imageFileId)) {
    await deleteImage(user._id, current.imageFileId);
  }
  const exercise = await Exercise.findOneAndUpdate({ _id: params.id, user: user._id }, { $set: body }, { returnDocument: 'after', runValidators: true }).lean();
  return { exercise };
});

// Exercises are archived, not deleted, so historical sessions keep valid references.
export const DELETE = route(async ({ user, params }) => {
  const inProgram = await Program.exists({ user: user._id, isActive: true, 'templates.blocks.slots.options': params.id });
  if (inProgram) {
    throw new HttpError(409, 'This exercise is used in your programme. Replace it there first.');
  }
  const res = await Exercise.updateOne({ _id: params.id, user: user._id }, { $set: { archived: true } });
  if (!res.matchedCount) throw notFound('Exercise');
  return { ok: true };
});
