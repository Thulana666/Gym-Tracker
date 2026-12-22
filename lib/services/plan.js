import { getActiveProgram } from '@/lib/seed';
import { loadProfile } from '@/lib/services/account';
import { overridesMap } from '@/lib/services/program';
import { plannedTemplateId } from '@/lib/schedule';
import { rangeKeys, startOfWeek } from '@/lib/dates';

/** Planned vs completed training days between from and to (inclusive, capped at today). */
export async function planVsDone(userId, from, to, today, sessions) {
  const [program, profile] = await Promise.all([getActiveProgram(userId), loadProfile(userId, today)]);
  const accountStart = profile.scheduleModeHistory?.[0]?.from || from;
  const start = from < accountStart ? accountStart : from;
  const end = to > today ? today : to;
  if (start > end) return { planned: 0, completed: 0, missed: 0, extra: 0, weeks: [], days: [], program, profile, accountStart };
  const overrides = await overridesMap(userId, start, end);
  const done = new Set(sessions.map((s) => s.dateKey));
  let planned = 0;
  let completed = 0;
  let missed = 0;
  let extra = 0;
  const weeks = new Map();
  const days = [];
  for (const d of rangeKeys(start, end)) {
    const isPlanned = !!plannedTemplateId(d, program, profile, overrides);
    if (isPlanned || done.has(d)) days.push({ dateKey: d, planned: isPlanned, done: done.has(d) });
    const wk = startOfWeek(d);
    if (!weeks.has(wk)) weeks.set(wk, { period: wk, planned: 0, done: 0 });
    const w = weeks.get(wk);
    if (isPlanned) {
      // Today's planned session still counts as open until it is logged or the day ends.
      if (done.has(d) || d < today) {
        planned += 1;
        w.planned += 1;
      }
      if (done.has(d)) completed += 1;
      else if (d < today) missed += 1;
    } else if (done.has(d)) extra += 1;
    if (done.has(d)) w.done += 1;
  }
  const weekList = [...weeks.values()].map((w) => ({ ...w, pct: w.planned ? Math.min(100, Math.round((w.done / w.planned) * 100)) : null }));
  return { planned, completed, missed, extra, weeks: weekList, days, program, profile, accountStart };
}
