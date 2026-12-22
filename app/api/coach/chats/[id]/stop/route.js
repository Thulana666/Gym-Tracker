import { route } from '@/lib/api';
import { askToStop } from '@/lib/coach/chats';
import { running } from '@/lib/coach/running';

/** Stops the answer being written. What was written so far is kept. */
export const POST = route(async ({ user, params }) => {
  const replyId = await askToStop(user._id, params.id);
  if (replyId) running.get(replyId)?.abort(new Error('stop'));
  return { ok: true };
});
