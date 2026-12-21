import { route, readJson, parse } from '@/lib/api';
import { overrideSchema, dateKey as dateKeySchema } from '@/lib/validators';
import { HttpError } from '@/lib/errors';
import { getActiveProgram } from '@/lib/seed';
import { overridesMap } from '@/lib/services/program';
import { loadProfile } from '@/lib/services/account';
import { plannedTemplateId, findTemplate, modeAt, gymClosed } from '@/lib/schedule';
import { rangeKeys, addDays } from '@/lib/dates';
import ScheduleOverride from '@/models/ScheduleOverride';
import WorkoutSession from '@/models/WorkoutSession';
import RecoveryLog from '@/models/RecoveryLog';

/** Calendar data: planned template, completed sessions and PR flags for every day in range. */
export const GET = route(async ({ user, url, today }) => {
  const from = url.searchParams.get('from') || addDays(today, -41);
  const to = url.searchParams.get('to') || addDays(today, 7);
  dateKeySchema.parse(from);
  dateKeySchema.parse(to);
  if (from > to || rangeKeys(from, to).length > 400) throw new HttpError(400, 'Invalid range.');
  const [program, profile, overrides, sessions, restLogs] = await Promise.all([
    getActiveProgram(user._id),
    loadProfile(user._id, today),
    overridesMap(user._id, from, to),
    WorkoutSession.find({ user: user._id, dateKey: { $gte: from, $lte: to } })
      .select('dateKey templateName templateId durationSec totals prCount')
      .lean(),
    RecoveryLog.find({ user: user._id, dateKey: { $gte: from, $lte: to }, restDay: true }).select('dateKey').lean(),
  ]);
  const accountStart = profile.scheduleModeHistory?.[0]?.from || profile.createdAt?.toISOString?.().slice(0, 10) || from;
  const byDay = new Map();
  for (const s of sessions) {
    if (!byDay.has(s.dateKey)) byDay.set(s.dateKey, []);
    byDay.get(s.dateKey).push(s);
  }
  const restSet = new Set(restLogs.map((r) => r.dateKey));
  const days = rangeKeys(from, to).map((d) => {
    const tid = plannedTemplateId(d, program, profile, overrides);
    const t = findTemplate(program, tid);
    const done = byDay.get(d) || [];
    const closed = gymClosed(d);
    let status = closed ? 'closed' : 'rest';
    if (done.length) status = done.some((s) => s.prCount > 0) ? 'pr' : 'completed';
    else if (t && d < today && d >= accountStart) status = 'missed';
    else if (t) status = d < accountStart ? 'none' : 'planned';
    return {
      dateKey: d,
      mode: modeAt(d, profile),
      planned: t ? { id: String(t._id), name: t.name } : null,
      closed,
      overridden: Object.prototype.hasOwnProperty.call(overrides, d),
      sessions: done,
      status,
      restLogged: restSet.has(d),
    };
  });
  return { days, today, accountStart };
});

/** Set or clear an override for a single day. */
export const POST = route(async ({ req, user }) => {
  const body = parse(overrideSchema, await readJson(req));
  await ScheduleOverride.updateOne(
    { user: user._id, dateKey: body.dateKey },
    { $set: { templateId: body.templateId, note: body.note } },
    { upsert: true }
  );
  return { ok: true };
});

export const DELETE = route(async ({ user, url }) => {
  const d = dateKeySchema.parse(url.searchParams.get('dateKey'));
  await ScheduleOverride.deleteOne({ user: user._id, dateKey: d });
  return { ok: true };
});
