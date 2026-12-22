import { route, readJson, parse } from '@/lib/api';
import { modeSchema } from '@/lib/validators';
import { HttpError } from '@/lib/errors';
import { getActiveProgram } from '@/lib/seed';
import { scheduleModes } from '@/lib/schedule';
import Profile from '@/models/Profile';

// Manual switch between schedule modes. History keeps past days accurate.
export const PUT = route(async ({ req, user, today }) => {
  const { mode } = parse(modeSchema, await readJson(req));
  const program = await getActiveProgram(user._id);
  if (!scheduleModes(program).some((m) => m.key === mode)) throw new HttpError(404, 'That schedule mode no longer exists.');
  const profile = await Profile.findOne({ user: user._id });
  const hist = (profile.scheduleModeHistory || []).filter((h) => h.from !== today);
  hist.push({ mode, from: today });
  profile.scheduleMode = mode;
  profile.scheduleModeHistory = hist;
  await profile.save();
  return { profile: profile.toObject() };
});
