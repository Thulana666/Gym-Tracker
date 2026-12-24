import { createHash, randomBytes, randomInt } from 'node:crypto';
import { HttpError } from '@/lib/errors';
import { CODE_ALPHABET, normaliseCode } from '@/lib/invites';
import { SYNC_CODE_LENGTH, SYNC_CODE_MINUTES } from '@/lib/constants';
import { addDays } from '@/lib/dates';
import { normaliseDay, mergeWearableDay, withoutDevice } from '@/lib/integrations/wearables';
import SyncDevice from '@/models/SyncDevice';
import SyncCode from '@/models/SyncCode';
import RecoveryLog from '@/models/RecoveryLog';
import Profile from '@/models/Profile';

const MAX_PHONES = 5;
const hash = (text) => createHash('sha256').update(text).digest('hex');
const view = (d) => ({ _id: d._id, name: d.name, linkedAt: d.createdAt, syncedAt: d.syncedAt, lastDay: d.lastDay });

export async function syncStatus(userId) {
  const [phones, stored] = await Promise.all([
    SyncDevice.find({ user: userId }).sort({ _id: 1 }).lean(),
    RecoveryLog.exists({ user: userId, 'device.source': 'health_connect' }),
  ]);
  return { phones: phones.map(view), hasData: !!stored };
}

/** Makes a new code and drops any earlier one, so only the code on the screen works. */
export async function createSyncCode(userId) {
  if ((await SyncDevice.countDocuments({ user: userId })) >= MAX_PHONES) throw new HttpError(400, `You already have ${MAX_PHONES} phones linked. Disconnect one first.`);
  const code = Array.from({ length: SYNC_CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
  const expiresAt = new Date(Date.now() + SYNC_CODE_MINUTES * 60000);
  await SyncCode.deleteMany({ user: userId });
  await SyncCode.create({ user: userId, codeHash: hash(code), expiresAt });
  return { code, expiresAt };
}

/** Trades a code for the phone's own key. Finding and removing the code is one step, so it works only once. */
export async function linkPhone({ code, name }) {
  const found = await SyncCode.findOneAndDelete({ codeHash: hash(normaliseCode(code)), expiresAt: { $gt: new Date() } }).lean();
  if (!found) throw new HttpError(400, 'That code does not work. It may have expired. Get a new one in 666 Fitness.');
  const token = randomBytes(32).toString('base64url');
  await SyncDevice.create({ user: found.user, name, tokenHash: hash(token) });
  const profile = await Profile.findOne({ user: found.user }).select('name').lean();
  return { token, athlete: profile?.name || '' };
}

/** The linked phone behind a request, from its `Authorization: Bearer` key. */
export async function phoneFrom(req) {
  const [, token] = /^Bearer ([\w-]{43})$/.exec(req.headers.get('authorization') || '') || [];
  const phone = token && (await SyncDevice.findOne({ tokenHash: hash(token) }).lean());
  if (!phone) throw new HttpError(401, 'This phone is not linked to 666 Fitness.');
  return phone;
}

export async function unlinkPhone(filter) {
  const res = await SyncDevice.deleteOne(filter);
  if (!res.deletedCount) throw new HttpError(404, 'That phone is already disconnected.');
  return { ok: true };
}

/** Files the phone's daily numbers under Recovery. What the athlete typed is never replaced. */
export async function saveDays(phone, rawDays) {
  const today = new Date().toISOString().slice(0, 10);
  const oldest = addDays(today, -40);
  const newest = addDays(today, 1); // it may already be tomorrow where the phone is
  const days = rawDays.map((d) => normaliseDay(d, 'health_connect')).filter((d) => d && d.dateKey >= oldest && d.dateKey <= newest);
  const user = phone.user;
  const logs = new Map((await RecoveryLog.find({ user, dateKey: { $in: days.map((d) => d.dateKey) } }).lean()).map((l) => [l.dateKey, l]));
  const ops = days.map((day) => {
    const log = logs.get(day.dateKey);
    const { device, sleepHours } = mergeWearableDay(log, day);
    const set = { device, ...(sleepHours == null ? {} : { sleepHours }) };
    // `updatedAt` in the filter: a check-in saved at this very moment wins, and the next sync fills the gaps.
    if (log) return { updateOne: { filter: { _id: log._id, updatedAt: log.updatedAt }, update: { $set: set } } };
    return { insertOne: { document: { user, dateKey: day.dateKey, source: 'device', ...set } } };
  });
  if (ops.length)
    await RecoveryLog.bulkWrite(ops, { ordered: false }).catch((err) => {
      if (err?.code !== 11000) throw err; // the day was created in the meantime
    });
  const lastDay = days.reduce((a, d) => (d.dateKey > a ? d.dateKey : a), phone.lastDay || '') || null;
  await SyncDevice.updateOne({ _id: phone._id }, { $set: { syncedAt: new Date(), lastDay } });
  return { saved: days.length };
}

/** Removes everything that came from the phone and keeps what the athlete entered. */
export async function deleteSynced(userId) {
  const logs = await RecoveryLog.find({ user: userId, 'device.source': 'health_connect' }).lean();
  const ops = logs.map((log) => {
    const left = withoutDevice(log);
    if (!left) return { deleteOne: { filter: { _id: log._id } } };
    return { updateOne: { filter: { _id: log._id }, update: { $unset: { device: 1, ...(left.sleepHours == null ? { sleepHours: 1 } : {}) } } } };
  });
  if (ops.length) await RecoveryLog.bulkWrite(ops);
  return { ok: true, days: logs.length };
}
