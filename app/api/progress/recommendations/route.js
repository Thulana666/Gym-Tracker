import { route, readJson, parse } from '@/lib/api';
import { decisionSchema } from '@/lib/validators';
import { HttpError } from '@/lib/errors';
import Recommendation from '@/models/Recommendation';
import Exercise from '@/models/Exercise';

// Stores the athlete's decision on a weight-increase suggestion. Nothing changes automatically.
export const POST = route(async ({ req, user }) => {
  const body = parse(decisionSchema, await readJson(req));
  if (!(await Exercise.exists({ _id: body.exerciseId, user: user._id }))) throw new HttpError(404, 'Exercise not found.');
  await Recommendation.updateOne(
    { user: user._id, exerciseId: body.exerciseId, basedOnSessionId: body.basedOnSessionId },
    { $set: { fromWeightKg: body.fromWeightKg, toWeightKg: body.toWeightKg, status: body.status, decidedAt: new Date() } },
    { upsert: true }
  );
  return { ok: true };
});

export const DELETE = route(async ({ user, url }) => {
  const exerciseId = url.searchParams.get('exerciseId');
  const basedOnSessionId = url.searchParams.get('basedOnSessionId');
  await Recommendation.deleteOne({ user: user._id, exerciseId, basedOnSessionId });
  return { ok: true };
});
