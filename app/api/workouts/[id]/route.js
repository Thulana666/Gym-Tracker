import { route, readJson, parse, notFound } from '@/lib/api';
import { sessionUpdateSchema } from '@/lib/validators';
import { updateSession, deleteSession, previousOf } from '@/lib/services/workouts';
import WorkoutSession from '@/models/WorkoutSession';
import PersonalRecord from '@/models/PersonalRecord';

export const GET = route(async ({ user, params }) => {
  const session = await WorkoutSession.findOne({ _id: params.id, user: user._id }).lean();
  if (!session) throw notFound('Workout');
  const [prs, previous] = await Promise.all([
    PersonalRecord.find({ user: user._id, sessionId: session._id }).lean(),
    previousOf(user._id, session),
  ]);
  return { session, prs, previous };
});

export const PUT = route(async ({ req, user, params }) => {
  const body = parse(sessionUpdateSchema, await readJson(req));
  const session = await updateSession(user._id, params.id, body);
  const prs = await PersonalRecord.find({ user: user._id, sessionId: session._id }).lean();
  return { session, prs };
});

export const DELETE = route(async ({ user, params }) => {
  await deleteSession(user._id, params.id);
  return { ok: true };
});
