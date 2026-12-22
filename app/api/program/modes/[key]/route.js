import { route, readJson, parse } from '@/lib/api';
import { scheduleModeUpdateSchema } from '@/lib/validators';
import { loadProfile } from '@/lib/services/account';
import { updateMode, deleteMode } from '@/lib/services/modes';

export const PUT = route(async ({ req, user, params }) => updateMode(user._id, params.key, parse(scheduleModeUpdateSchema, await readJson(req))));

export const DELETE = route(async ({ user, params, today }) => deleteMode(user._id, params.key, await loadProfile(user._id, today), today));
