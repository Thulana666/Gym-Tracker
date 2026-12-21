import { route, readJson, parse } from '@/lib/api';
import { modeSchema } from '@/lib/validators';
import Profile from '@/models/Profile';

// Manual switch between University and Vacation schedules. History keeps past days accurate.
export const PUT = route(async ({ req, user, today }) => {
  const { mode } = parse(modeSchema, await readJson(req));
  const profile = await Profile.findOne({ user: user._id });
  const hist = (profile.scheduleModeHistory || []).filter((h) => h.from !== today);
  hist.push({ mode, from: today });
  profile.scheduleMode = mode;
  profile.scheduleModeHistory = hist;
  await profile.save();
  return { profile: profile.toObject() };
});
