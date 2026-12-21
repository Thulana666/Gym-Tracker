import { route, readJson, parse } from '@/lib/api';
import { duplicateSchema } from '@/lib/validators';
import { duplicateSession } from '@/lib/services/workouts';

export const POST = route(async ({ req, user, params }) => {
  const body = parse(duplicateSchema, await readJson(req));
  const { session } = await duplicateSession(user._id, params.id, body);
  return { session };
});
