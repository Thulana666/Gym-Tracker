import { route } from '@/lib/api';
import Notification from '@/models/Notification';

export const GET = route(async ({ user }) => {
  const items = await Notification.find({ user: user._id }).sort({ createdAt: -1 }).limit(30).lean();
  return { items, unread: items.filter((i) => !i.read).length };
});

export const POST = route(async ({ user }) => {
  await Notification.updateMany({ user: user._id, read: false }, { $set: { read: true } });
  return { ok: true };
});
