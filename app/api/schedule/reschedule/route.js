import { route, readJson, parse } from '@/lib/api';
import { rescheduleSchema } from '@/lib/validators';
import { HttpError } from '@/lib/errors';
import { getActiveProgram } from '@/lib/seed';
import { overridesMap } from '@/lib/services/program';
import { loadProfile } from '@/lib/services/account';
import { plannedTemplateId } from '@/lib/schedule';
import ScheduleOverride from '@/models/ScheduleOverride';

// Moves the workout planned on `from` to `to`; `from` becomes a rest day.
export const POST = route(async ({ req, user, today }) => {
  const { from, to } = parse(rescheduleSchema, await readJson(req));
  if (from === to) throw new HttpError(400, 'Pick a different day.');
  const [program, profile, overrides] = await Promise.all([
    getActiveProgram(user._id),
    loadProfile(user._id, today),
    overridesMap(user._id, from < to ? from : to, from < to ? to : from),
  ]);
  const tid = plannedTemplateId(from, program, profile, overrides);
  if (!tid) throw new HttpError(400, 'There is no workout planned on that day.');
  await ScheduleOverride.updateOne({ user: user._id, dateKey: from }, { $set: { templateId: null, note: `Moved to ${to}` } }, { upsert: true });
  await ScheduleOverride.updateOne({ user: user._id, dateKey: to }, { $set: { templateId: tid, note: `Moved from ${from}` } }, { upsert: true });
  return { ok: true };
});
