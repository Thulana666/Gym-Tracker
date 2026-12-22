import Exercise from '@/models/Exercise';
import Program from '@/models/Program';
import Food from '@/models/Food';
import { EXERCISES } from '@/data/exercises';
import { TEMPLATES, SCHEDULES } from '@/data/program';
import { FOODS } from '@/data/foods';
import { DEFAULT_MODES } from '@/lib/constants';
import { scheduleModes } from '@/lib/schedule';

/** Inserts any default exercises the user does not have yet (never overwrites edits). */
export async function ensureExercises(userId) {
  const existing = await Exercise.find({ user: userId }).select('key').lean();
  const have = new Set(existing.map((e) => e.key));
  const missing = EXERCISES.filter((e) => !have.has(e.key)).map((e) => ({ ...e, user: userId }));
  if (missing.length) await Exercise.insertMany(missing, { ordered: false });
  const all = await Exercise.find({ user: userId }).select('_id key').lean();
  return Object.fromEntries(all.map((e) => [e.key, e._id]));
}

export function buildDefaultProgram(idByKey) {
  return TEMPLATES.map((t) => ({
    ...t,
    blocks: t.blocks.map((blk) => ({
      ...blk,
      slots: blk.slots.map((opts) => ({ options: opts.map((k) => idByKey[k]).filter(Boolean), selected: 0 })),
    })),
  }));
}

/**
 * Creates the default programme and makes it the active one. Modes the athlete added to
 * `previous` come along: their days point at the restored sessions, and a day whose session
 * is not part of the default programme becomes a rest day.
 */
export async function createDefaultProgram(userId, previous = null) {
  const idByKey = await ensureExercises(userId);
  await Program.updateMany({ user: userId, isActive: true }, { $set: { isActive: false } });
  const program = await Program.create({ user: userId, templates: buildDefaultProgram(idByKey) });
  const tid = Object.fromEntries(program.templates.map((t) => [t.key, t._id]));
  const week = (s) => Object.fromEntries(Object.entries(s).map(([d, k]) => [d, k ? tid[k] : null]));
  const added = previous ? scheduleModes(previous, { archived: true }).filter((m) => !SCHEDULES[m.key]) : [];
  const oldKey = Object.fromEntries((previous?.templates || []).map((t) => [String(t._id), t.key]));
  const carried = (w) => Object.fromEntries(Object.entries(w || {}).map(([d, id]) => [d, (id && tid[oldKey[String(id)]]) || null]));
  program.schedules = {
    university: week(SCHEDULES.university),
    vacation: week(SCHEDULES.vacation),
    ...Object.fromEntries(added.map((m) => [m.key, carried(previous.schedules?.[m.key])])),
  };
  if (added.length) program.modes = [...DEFAULT_MODES, ...added];
  await program.save();
  return program;
}

export async function ensureFoods() {
  const count = await Food.countDocuments({ user: null });
  if (count >= FOODS.length) return;
  await Food.bulkWrite(
    FOODS.map((f) => ({
      updateOne: { filter: { key: f.key }, update: { $setOnInsert: { ...f, user: null } }, upsert: true },
    }))
  );
}

export async function getActiveProgram(userId) {
  let program = await Program.findOne({ user: userId, isActive: true }).lean();
  if (!program) {
    await createDefaultProgram(userId);
    program = await Program.findOne({ user: userId, isActive: true }).lean();
  }
  return program;
}
