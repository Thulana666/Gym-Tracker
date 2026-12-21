import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { route, readJson } from '@/lib/api';
import { HttpError } from '@/lib/errors';
import { clearSessionCookie } from '@/lib/session';
import { deleteAllImages } from '@/lib/files';
import { User } from '@/models';

// Permanently deletes the account and every document that belongs to it.
export const DELETE = route(async ({ req, user }) => {
  const { password, confirm } = await readJson(req);
  if (confirm !== 'DELETE') throw new HttpError(400, 'Type DELETE to confirm.');
  const doc = await User.findById(user._id).select('+passwordHash');
  if (!password || !(await bcrypt.compare(password, doc.passwordHash))) throw new HttpError(400, 'Password is incorrect.');
  for (const name of Object.keys(mongoose.models)) {
    if (name === 'User') continue;
    const M = mongoose.models[name];
    if (M.schema.path('user')) await M.deleteMany({ user: user._id });
  }
  await deleteAllImages(user._id);
  await User.deleteOne({ _id: user._id });
  await clearSessionCookie();
  return { ok: true };
});
