import { route, readJson, parse } from '@/lib/api';
import { profileSchema } from '@/lib/validators';
import { deleteImage } from '@/lib/files';
import Profile from '@/models/Profile';
import { loadProfile } from '@/lib/services/account';
import { listModes } from '@/lib/services/modes';

export const GET = route(async ({ user, today }) => {
  const [profile, modes] = await Promise.all([loadProfile(user._id, today), listModes(user._id)]);
  return { email: user.email, profile, modes };
});

export const PUT = route(async ({ req, user, today }) => {
  const body = parse(profileSchema, await readJson(req));
  const current = await loadProfile(user._id, today);
  const $set = {};
  for (const [k, v] of Object.entries(body)) {
    if (k === 'nutrition' || k === 'prefs') {
      for (const [k2, v2] of Object.entries(v)) $set[`${k}.${k2}`] = v2;
    } else $set[k] = v;
  }
  if ('avatarFileId' in body && current.avatarFileId && String(current.avatarFileId) !== String(body.avatarFileId)) {
    await deleteImage(user._id, current.avatarFileId);
  }
  const profile = await Profile.findOneAndUpdate({ user: user._id }, { $set }, { returnDocument: 'after', runValidators: true }).lean();
  return { email: user.email, profile, modes: await listModes(user._id) };
});
