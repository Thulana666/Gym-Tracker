import { randomInt } from 'node:crypto';
import User from '@/models/User';
import Invite from '@/models/Invite';
import { HttpError } from '@/lib/errors';
import { CODE_ALPHABET, CODE_LENGTH, INVITE_DAYS, normaliseCode, formatCode } from '@/lib/invites';

const MAX_OPEN = 20;
const REFUSED = 'This invite code does not work. It may have expired or been used already.';

const newCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

// MongoDB clears expired invites about once a minute, so every check looks at the date itself.
const usable = (code) => ({ code: normaliseCode(code), expiresAt: { $gt: new Date() }, $expr: { $lt: ['$usedCount', '$maxUses'] } });

/** The owner is the oldest account: the one made before sign-up closed. Only they can invite. */
export async function isOwner(userId) {
  const first = await User.findOne().sort({ _id: 1 }).select('_id').lean();
  return !!first && String(first._id) === String(userId);
}

async function assertOwner(userId) {
  if (!(await isOwner(userId))) throw new HttpError(403, 'Only the owner of this app can manage invites.');
}

const view = (i) => ({ _id: i._id, code: formatCode(i.code), note: i.note, maxUses: i.maxUses, usedCount: i.usedCount, expiresAt: i.expiresAt });

export async function listInvites(userId) {
  if (!(await isOwner(userId))) return { owner: false, invites: [] };
  const invites = await Invite.find({ user: userId, expiresAt: { $gt: new Date() } }).sort({ _id: -1 }).lean();
  return { owner: true, invites: invites.map(view) };
}

export async function createInvite(userId, { note, maxUses }) {
  await assertOwner(userId);
  const open = await Invite.countDocuments({ user: userId, expiresAt: { $gt: new Date() }, $expr: { $lt: ['$usedCount', '$maxUses'] } });
  if (open >= MAX_OPEN) throw new HttpError(400, 'You have a lot of unused invites. Cancel some first.');
  const invite = await Invite.create({ user: userId, code: newCode(), note, maxUses, expiresAt: new Date(Date.now() + INVITE_DAYS * 86400000) });
  return { invite: view(invite) };
}

export async function deleteInvite(userId, id) {
  await assertOwner(userId);
  const res = await Invite.deleteOne({ _id: id, user: userId });
  if (!res.deletedCount) throw new HttpError(404, 'That invite no longer exists.');
  return { ok: true };
}

export async function inviteWorks(code) {
  return !!normaliseCode(code) && !!(await Invite.exists(usable(code)));
}

export async function assertInvite(code) {
  if (!normaliseCode(code)) throw new HttpError(403, 'You need an invite code to create an account.');
  if (!(await inviteWorks(code))) throw new HttpError(403, REFUSED);
}

/** Counts one use. The check and the count are one step, so a code can never be used too often. */
export async function claimInvite(code) {
  const invite = await Invite.findOneAndUpdate(usable(code), { $inc: { usedCount: 1 } }).select('_id').lean();
  if (!invite) throw new HttpError(403, REFUSED);
  return () => Invite.updateOne({ _id: invite._id }, { $inc: { usedCount: -1 } });
}
