import { after } from 'next/server';
import { route, readJson, parse, notFound } from '@/lib/api';
import { pushTargetSchema } from '@/lib/validators';
import { sendPush } from '@/lib/push';
import PushDevice from '@/models/PushDevice';

const DELAY_MS = 6000; // time to lock the phone

export const POST = route(async ({ req, user }) => {
  const { endpoint } = parse(pushTargetSchema, await readJson(req));
  const device = await PushDevice.findOne({ endpoint, user: user._id }).lean();
  if (!device) throw notFound('Device');
  after(async () => {
    await new Promise((r) => setTimeout(r, DELAY_MS));
    await sendPush(device, { type: 'test' });
  });
  return { ok: true };
});
