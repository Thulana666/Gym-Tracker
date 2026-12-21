import { after } from 'next/server';
import { route, readJson, parse, notFound } from '@/lib/api';
import { restAlertSchema } from '@/lib/validators';
import { connectDB } from '@/lib/db';
import { sendPush } from '@/lib/push';
import PushDevice from '@/models/PushDevice';

// The request is answered at once; `after` then waits out the rest and sends the alert.
// A rest longer than HOLD_MS is handed to a fresh request before this one times out.
export const maxDuration = 300;
const HOLD_MS = 240000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const POST = route(async ({ req, user }) => {
  const { endpoint, endsAt, inMs } = parse(restAlertSchema, await readJson(req));
  const device = await PushDevice.findOneAndUpdate({ endpoint, user: user._id }, { $set: { alertAt: endsAt } }, { returnDocument: 'after' }).lean();
  if (!device) throw notFound('Device');
  if (endsAt == null) return { ok: true };

  const url = req.url;
  const cookie = req.headers.get('cookie') || '';
  after(async () => {
    const hold = Math.min(inMs, HOLD_MS);
    await sleep(hold);
    await connectDB();
    const still = { _id: device._id, alertAt: endsAt };
    if (inMs > hold) {
      if (await PushDevice.exists(still))
        await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify({ endpoint, endsAt, inMs: inMs - hold }) });
      return;
    }
    // Claim the alert atomically: a skipped, changed or repeated rest sends nothing here.
    const due = await PushDevice.findOneAndUpdate(still, { $set: { alertAt: null } }).lean();
    if (due) await sendPush(due, { type: 'rest-over', endsAt });
  });
  return { ok: true };
});
