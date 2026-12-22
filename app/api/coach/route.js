import { route } from '@/lib/api';
import { coachReady } from '@/lib/coach/provider';
import { dailyLimit, usedToday } from '@/lib/coach/limits';
import { listChats } from '@/lib/coach/chats';
import { isOwner } from '@/lib/services/invites';

/** Whether the coach is switched on, today's usage and the list of conversations. */
export const GET = route(async ({ req, user }) => {
  const ready = coachReady(req);
  const [chats, used, owner] = await Promise.all([listChats(user._id), usedToday(user._id), ready ? false : isOwner(user._id)]);
  return { ready, owner, chats, used, limit: dailyLimit() };
});
