// Web Push: how the server reaches a locked phone. Chrome on Android freezes a background
// page after about a minute, so a timer inside the app cannot announce the end of a rest.
import { sendNotification } from 'web-push';
import { vapidKeys } from './vapid.js';
import PushDevice from '@/models/PushDevice';

const subject = () => `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || '666-fitness.vercel.app'}`;

/** Sends a small JSON payload. Returns false, and forgets the device, once it has unsubscribed. */
export async function sendPush(device, payload, { ttl = 120 } = {}) {
  try {
    await sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, JSON.stringify(payload), {
      vapidDetails: { subject: subject(), ...vapidKeys() },
      TTL: ttl,
      urgency: 'high', // wakes a dozing phone straight away
      timeout: 10000,
    });
    return true;
  } catch (err) {
    if ([403, 404, 410].includes(err?.statusCode)) await PushDevice.deleteOne({ _id: device._id });
    else console.error('[push]', err?.statusCode || '', err?.message);
    return false;
  }
}
