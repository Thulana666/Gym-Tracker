import { route, readJson, parse } from '@/lib/api';
import { recoverySchema, dateKey as dk } from '@/lib/validators';
import { addDays, diffDays } from '@/lib/dates';
import { readiness, recoveryObservations } from '@/lib/calc/recovery';
import { workingParts } from '@/lib/calc/sets';
import { MUSCLE_KEYS } from '@/lib/constants';
import { loadProfile } from '@/lib/services/account';
import RecoveryLog from '@/models/RecoveryLog';
import WorkoutSession from '@/models/WorkoutSession';

export const GET = route(async ({ user, url, today }) => {
  const days = Math.min(365, Number(url.searchParams.get('days')) || 30);
  const from = addDays(today, -(days - 1));
  const [logs, sessions, profile] = await Promise.all([
    RecoveryLog.find({ user: user._id, dateKey: { $gte: addDays(today, -Math.max(days, 14)) } }).sort({ dateKey: 1 }).lean(),
    WorkoutSession.find({ user: user._id, dateKey: { $gte: addDays(today, -20) } }).select('dateKey entries').lean(),
    loadProfile(user._id, today),
  ]);
  const lastTrained = {};
  for (const s of sessions)
    for (const p of workingParts(s)) {
      const m = p.exercise.primary;
      if (!lastTrained[m] || s.dateKey > lastTrained[m]) lastTrained[m] = s.dateKey;
    }
  const todayLog = logs.find((l) => l.dateKey === today) || null;
  const latest = logs[logs.length - 1] || null;
  const trainedDays = new Set(sessions.map((s) => s.dateKey));
  // Only days since the athlete started count; days before the account are not rest days.
  const start = profile.scheduleModeHistory?.[0]?.from || today;
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, -i)).filter((d) => d >= start);
  const restDays7 = last7.filter((d) => !trainedDays.has(d)).length;
  return {
    logs: logs.filter((l) => l.dateKey >= from).map((l) => ({ ...l, readiness: readiness(l)?.score ?? null })),
    today: todayLog,
    readiness: readiness(todayLog || latest),
    readinessFrom: (todayLog || latest)?.dateKey || null,
    observations: recoveryObservations({ logs, sessions, today }),
    restDays7,
    trackedDays7: last7.length,
    muscles: MUSCLE_KEYS.filter((m) => m !== 'cardio').map((m) => ({ muscle: m, lastDate: lastTrained[m] || null, daysAgo: lastTrained[m] ? diffDays(lastTrained[m], today) : null })),
  };
});

// One check-in per day: saving again updates that day.
export const POST = route(async ({ req, user }) => {
  const body = parse(recoverySchema, await readJson(req));
  const item = await RecoveryLog.findOneAndUpdate(
    { user: user._id, dateKey: body.dateKey },
    { $set: body },
    { upsert: true, returnDocument: 'after', runValidators: true }
  ).lean();
  return { item };
});

export const DELETE = route(async ({ user, url }) => {
  await RecoveryLog.deleteOne({ user: user._id, dateKey: dk.parse(url.searchParams.get('dateKey')) });
  return { ok: true };
});
