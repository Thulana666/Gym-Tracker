import { route, readJson, parse } from '@/lib/api';
import { inviteSchema } from '@/lib/validators';
import { listInvites, createInvite } from '@/lib/services/invites';

/** Invites made by the owner. Everyone else gets { owner: false } and no list. */
export const GET = route(async ({ user }) => listInvites(user._id));

export const POST = route(async ({ req, user }) => createInvite(user._id, parse(inviteSchema, await readJson(req))));
