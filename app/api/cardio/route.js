import { route, readJson, parse } from '@/lib/api';
import { cardioSchema, dateKey as dk } from '@/lib/validators';
import { createIdempotent } from '@/lib/crud';
import { addDays, startOfWeek } from '@/lib/dates';
import { getActiveProgram } from '@/lib/seed';
import { loadProfile } from '@/lib/services/account';
import { overridesMap } from '@/lib/services/program';
import { plannedTemplateId, findTemplate } from '@/lib/schedule';
import { rangeKeys } from '@/lib/dates';
import CardioSession from '@/models/CardioSession';

export const GET = route(async ({ user, url, today }) => {
  const from = url.searchParams.get('from') ? dk.parse(url.searchParams.get('from')) : addDays(today, -83);
  const items = await CardioSession.find({ user: user._id, dateKey: { $gte: from } }).sort({ dateKey: -1, createdAt: -1 }).lean();
  // Planned cardio days (templates with required cardio) vs days with cardio logged, per week.
  const [program, profile] = await Promise.all([getActiveProgram(user._id), loadProfile(user._id, today)]);
  const start = from < (profile.scheduleModeHistory?.[0]?.from || from) ? profile.scheduleModeHistory[0].from : from;
  const overrides = await overridesMap(user._id, start, today);
  const doneDays = new Set(items.map((i) => i.dateKey));
  const weeks = new Map();
  for (const d of rangeKeys(startOfWeek(start), today)) {
    const wk = startOfWeek(d);
    if (!weeks.has(wk)) weeks.set(wk, { period: wk, minutes: 0, sessions: 0, plannedDays: 0, doneDays: 0 });
    const w = weeks.get(wk);
    const t = d >= start ? findTemplate(program, plannedTemplateId(d, program, profile, overrides)) : null;
    if (t?.cardio?.required) {
      w.plannedDays += 1;
      if (doneDays.has(d)) w.doneDays += 1;
    }
  }
  for (const i of items) {
    const w = weeks.get(startOfWeek(i.dateKey));
    if (w) {
      w.minutes += i.minutes || 0;
      w.sessions += 1;
    }
  }
  return { items, weeks: [...weeks.values()] };
});

export const POST = route(async ({ req, user }) => {
  const body = parse(cardioSchema, await readJson(req));
  return { item: await createIdempotent(CardioSession, user, body) };
});
