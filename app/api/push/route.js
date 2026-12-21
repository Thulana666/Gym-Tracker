import { route, readJson, parse } from '@/lib/api';
import { pushDeviceSchema, pushTargetSchema } from '@/lib/validators';
import { vapidKeys } from '@/lib/vapid';
import PushDevice from '@/models/PushDevice';

export const GET = route(async () => ({ publicKey: vapidKeys().publicKey }));

// Registers this browser. The endpoint is unique, so another account signing in on the same
// phone takes the registration over instead of both receiving alerts.
export const POST = route(async ({ req, user }) => {
  const { endpoint, keys } = parse(pushDeviceSchema, await readJson(req));
  await PushDevice.updateOne({ endpoint }, { $set: { user: user._id, p256dh: keys.p256dh, auth: keys.auth, alertAt: null } }, { upsert: true });
  return { ok: true };
});

export const DELETE = route(async ({ req, user }) => {
  const { endpoint } = parse(pushTargetSchema, await readJson(req));
  await PushDevice.deleteOne({ endpoint, user: user._id });
  return { ok: true };
});
