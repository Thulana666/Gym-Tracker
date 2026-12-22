import { route, readJson, parse } from '@/lib/api';
import { programSchema } from '@/lib/validators';
import { HttpError } from '@/lib/errors';
import { getActiveProgram } from '@/lib/seed';
import { EXERCISE_SUMMARY, cleanWeek } from '@/lib/services/program';
import { scheduleModes } from '@/lib/schedule';
import Program from '@/models/Program';
import Exercise from '@/models/Exercise';

export const GET = route(async ({ user }) => {
  const program = await getActiveProgram(user._id);
  const exercises = await Exercise.find({ user: user._id }).select(EXERCISE_SUMMARY).sort({ name: 1 }).lean();
  return { program, exercises };
});

export const PUT = route(async ({ req, user }) => {
  const body = parse(programSchema, await readJson(req));
  const program = await getActiveProgram(user._id);

  const ids = new Set();
  body.templates.forEach((t) => t.blocks.forEach((b) => b.slots.forEach((s) => s.options.forEach((o) => ids.add(o)))));
  const owned = await Exercise.countDocuments({ user: user._id, _id: { $in: [...ids] } });
  if (owned !== ids.size) throw new HttpError(400, 'The programme references exercises that are not in your library.');

  for (const t of body.templates) {
    for (const b of t.blocks) {
      if (b.repMin > b.repMax) throw new HttpError(400, `"${t.name}": rep range minimum must not exceed the maximum.`);
      b.kind = b.slots.length > 1 ? 'superset' : 'straight';
      b.slots.forEach((s) => (s.selected = Math.min(s.selected, s.options.length - 1)));
    }
  }
  const updated = await Program.findOneAndUpdate(
    { _id: program._id, user: user._id },
    { $set: { name: body.name, templates: body.templates } },
    { returnDocument: 'after', runValidators: true }
  );
  // Weeks may only reference templates that still exist. A mode missing from the request (an app
  // opened before it was added) keeps its week, and so does a removed mode that past days use.
  updated.schedules = Object.fromEntries(
    scheduleModes(program, { archived: true }).map((m) => {
      const week = (!m.archived && body.schedules[m.key]) || program.schedules?.[m.key];
      return [m.key, cleanWeek(week, updated.templates)];
    })
  );
  await updated.save();
  return { program: updated.toObject({ flattenMaps: true }) };
});
