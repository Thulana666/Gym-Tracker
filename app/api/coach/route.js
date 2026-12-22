import { route } from '@/lib/api';
import { coachRules } from '@/lib/coach/provider';
import { dailyLimit, usedToday } from '@/lib/coach/limits';
import { listChats } from '@/lib/coach/chats';
import { isOwner } from '@/lib/services/invites';

/** Whether this account can use the coach, today's usage and the list of conversations. */
export const GET = route(async ({ req, user }) => {
  const { ready, trainingOnly, ownerOnly } = coachRules(req);
  const [chats, used, owner] = await Promise.all([listChats(user._id), usedToday(user._id), isOwner(user._id)]);
  const reserved = ownerOnly && !owner;
  return { ready: ready && !reserved, reserved, trainingOnly, owner, chats, used, limit: dailyLimit() };
});
