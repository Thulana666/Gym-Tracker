import { route } from '@/lib/api';
import Achievement from '@/models/Achievement';

export const POST = route(async ({ user }) => {
  await Achievement.updateMany({ user: user._id, seen: false }, { $set: { seen: true } });
  return { ok: true };
});
