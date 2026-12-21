import bcrypt from 'bcryptjs';
import { route, readJson, parse } from '@/lib/api';
import { passwordChangeSchema } from '@/lib/validators';
import { HttpError } from '@/lib/errors';
import { setSessionCookie } from '@/lib/session';
import User from '@/models/User';

export const POST = route(async ({ req, user }) => {
  const { currentPassword, newPassword } = parse(passwordChangeSchema, await readJson(req));
  const doc = await User.findById(user._id).select('+passwordHash');
  if (!(await bcrypt.compare(currentPassword, doc.passwordHash))) throw new HttpError(400, 'Current password is incorrect.');
  doc.passwordHash = await bcrypt.hash(newPassword, 12);
  doc.tokenVersion = (doc.tokenVersion || 0) + 1; // signs out other devices
  await doc.save();
  await setSessionCookie(doc);
  return { ok: true };
});
