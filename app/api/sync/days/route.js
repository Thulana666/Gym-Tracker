import { route, readJson, parse } from '@/lib/api';
import { syncDaysSchema } from '@/lib/validators';
import { phoneFrom, saveDays } from '@/lib/services/sync';

// Called by the phone app with its own key. It can add days; it cannot read anything.
export const POST = route(
  async ({ req }) => {
    const phone = await phoneFrom(req);
    return saveDays(phone, parse(syncDaysSchema, await readJson(req)).days);
  },
  { auth: false }
);
