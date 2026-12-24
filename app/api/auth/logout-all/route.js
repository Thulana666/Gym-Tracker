import { route } from '@/lib/api';
import { clearSessionCookie } from '@/lib/session';
import User from '@/models/User';
import SyncDevice from '@/models/SyncDevice';

// Invalidates every existing session token by bumping tokenVersion, and unlinks 666 Sync phones.
export const POST = route(async ({ user }) => {
  await User.updateOne({ _id: user._id }, { $inc: { tokenVersion: 1 } });
  await SyncDevice.deleteMany({ user: user._id });
  await clearSessionCookie();
  return { ok: true };
});
