import { z } from 'zod';
import { route, readJson, parse } from '@/lib/api';
import { deleteChat, getChat, renameChat } from '@/lib/coach/chats';

const renameSchema = z.object({ title: z.string().trim().min(1, 'Give the conversation a name.').max(80, 'Keep the name under 80 characters.') });

export const GET = route(async ({ user, params }) => ({ chat: await getChat(user._id, params.id) }));

export const PATCH = route(async ({ req, user, params }) => {
  const { title } = parse(renameSchema, await readJson(req));
  return { chat: await renameChat(user._id, params.id, title) };
});

export const DELETE = route(async ({ user, params }) => {
  await deleteChat(user._id, params.id);
  return { ok: true };
});
