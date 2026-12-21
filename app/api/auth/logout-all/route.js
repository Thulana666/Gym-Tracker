import { route } from '@/lib/api';
import { clearSessionCookie } from '@/lib/session';
import User from '@/models/User';

// Invalidates every existing session token by bumping tokenVersion.
export const POST = route(async ({ user }) => {
  await User.updateOne({ _id: user._id }, { $inc: { tokenVersion: 1 } });
  await clearSessionCookie();
  return { ok: true };
});
