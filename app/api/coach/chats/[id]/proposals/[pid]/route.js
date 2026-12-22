import { z } from 'zod';
import { route, readJson, parse, isObjectId, notFound } from '@/lib/api';
import { decide } from '@/lib/coach/chats';

const decisionSchema = z.object({ status: z.enum(['applied', 'dismissed']) });

/** Records the athlete's decision. The change itself goes through the app's normal requests. */
export const PATCH = route(async ({ req, user, params }) => {
  if (!isObjectId(params.pid)) throw notFound('Suggestion');
  const { status } = parse(decisionSchema, await readJson(req));
  await decide(user._id, params.id, params.pid, status);
  return { ok: true };
});
