import { route, readJson, parse } from '@/lib/api';
import { scheduleModeSchema } from '@/lib/validators';
import { createMode } from '@/lib/services/modes';

/** Adds a schedule mode. It is not switched to: that stays a separate, deliberate step. */
export const POST = route(async ({ req, user }) => createMode(user._id, parse(scheduleModeSchema, await readJson(req))));
