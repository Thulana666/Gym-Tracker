import { route, readJson, parse } from '@/lib/api';
import { syncLinkSchema } from '@/lib/validators';
import { linkPhone, phoneFrom, unlinkPhone } from '@/lib/services/sync';

// Called by the phone app, which has no session: it proves itself with the code, then with its own key.
export const POST = route(async ({ req }) => linkPhone(parse(syncLinkSchema, await readJson(req))), { auth: false });
export const DELETE = route(async ({ req }) => unlinkPhone({ _id: (await phoneFrom(req))._id }), { auth: false });
