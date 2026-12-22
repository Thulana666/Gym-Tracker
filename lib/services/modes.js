import { randomBytes } from 'node:crypto';
import Program from '@/models/Program';
import WorkoutSession from '@/models/WorkoutSession';
import { HttpError, notFound } from '@/lib/errors';
import { getActiveProgram } from '@/lib/seed';
import { cleanWeek } from '@/lib/services/program';
import { scheduleModes, modeAt } from '@/lib/schedule';
import { MAX_MODES } from '@/lib/constants';

const plain = ({ key, label, icon, archived }) => ({ key, label, icon, archived: !!archived });

/** Names and icons for every mode, removed ones included, so past days can still be labelled. */
export async function listModes(userId) {
  // Reads only: opening the app must not create a programme for a brand new account.
  const program = await Program.findOne({ user: userId, isActive: true }).select('modes').lean();
  return scheduleModes(program, { archived: true }).map(plain);
}

async function load(userId) {
  const program = await getActiveProgram(userId);
  return { program, modes: scheduleModes(program, { archived: true }).map(plain) };
}

function assertNameFree(modes, label, ownKey) {
  const same = (m) => !m.archived && m.key !== ownKey && m.label.toLowerCase() === label.toLowerCase();
  if (modes.some(same)) throw new HttpError(409, `You already have a mode called “${label}”.`);
}

const save = (userId, program, update) =>
  Program.findOneAndUpdate({ _id: program._id, user: userId }, update, { returnDocument: 'after', runValidators: true }).lean();

export async function createMode(userId, { label, icon, week }) {
  const { program, modes } = await load(userId);
  if (modes.filter((m) => !m.archived).length >= MAX_MODES) throw new HttpError(400, `You can have up to ${MAX_MODES} schedule modes.`);
  assertNameFree(modes, label);
  const key = `m${randomBytes(6).toString('hex')}`;
  const updated = await save(userId, program, {
    $set: { modes: [...modes, plain({ key, label, icon })], [`schedules.${key}`]: cleanWeek(week, program.templates) },
  });
  return { program: updated, key };
}

export async function updateMode(userId, key, { label, icon, week }) {
  const { program, modes } = await load(userId);
  const mode = modes.find((m) => m.key === key && !m.archived);
  if (!mode) throw new HttpError(404, 'That schedule mode no longer exists.');
  if (label) assertNameFree(modes, label, key);
  const next = { ...mode, ...(label ? { label } : {}), ...(icon ? { icon } : {}) };
  const $set = { modes: modes.map((m) => (m.key === key ? next : m)) };
  if (week) $set[`schedules.${key}`] = cleanWeek(week, program.templates);
  return { program: await save(userId, program, { $set }) };
}

/**
 * Removes a mode. If past days or logged workouts used it, it is only hidden: its week still
 * decides what was planned on those days, and its name is still shown there.
 */
export async function deleteMode(userId, key, profile, today) {
  const { program, modes } = await load(userId);
  if (!modes.some((m) => m.key === key && !m.archived)) throw new HttpError(404, 'That schedule mode no longer exists.');
  if (profile.scheduleMode === key || modeAt(today, profile) === key) throw new HttpError(409, 'This mode is in use. Switch to another one first, then delete it.');
  if (modes.filter((m) => !m.archived).length <= 1) throw new HttpError(409, 'Keep at least one schedule mode.');
  const used = (profile.scheduleModeHistory || []).some((h) => h.mode === key) || (await WorkoutSession.exists({ user: userId, scheduleMode: key }));
  const update = used
    ? { $set: { modes: modes.map((m) => (m.key === key ? { ...m, archived: true } : m)) } }
    : { $set: { modes: modes.filter((m) => m.key !== key) }, $unset: { [`schedules.${key}`]: 1 } };
  return { program: await save(userId, program, update) };
}
