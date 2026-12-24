import { route, readJson, parse } from '@/lib/api';
import { recoverySchema, dateKey as dk } from '@/lib/validators';
import { addDays, diffDays } from '@/lib/dates';
import { readiness, recoveryObservations, isCheckIn } from '@/lib/calc/recovery';
import { checkInSleep } from '@/lib/integrations/wearables';
import { workingParts } from '@/lib/calc/sets';
import { MUSCLE_KEYS } from '@/lib/constants';
import { loadProfile } from '@/lib/services/account';
import RecoveryLog from '@/models/RecoveryLog';
import WorkoutSession from '@/models/WorkoutSession';
import SyncDevice from '@/models/SyncDevice';

export const GET = route(async ({ user, url, today }) => {
  const days = Math.min(365, Number(url.searchParams.get('days')) || 30);
  const from = addDays(today, -(days - 1));
  const [logs, sessions, profile, phones] = await Promise.all([
    RecoveryLog.find({ user: user._id, dateKey: { $gte: addDays(today, -Math.max(days, 14)) } }).sort({ dateKey: 1 }).lean(),
    WorkoutSession.find({ user: user._id, dateKey: { $gte: addDays(today, -20) } }).select('dateKey entries').lean(),
    loadProfile(user._id, today),
    SyncDevice.find({ user: user._id }).sort({ syncedAt: -1 }).select('syncedAt').lean(),
  ]);
  const lastTrained = {};
  for (const s of sessions)
    for (const p of workingParts(s)) {
      const m = p.exercise.primary;
      if (!lastTrained[m] || s.dateKey > lastTrained[m]) lastTrained[m] = s.dateKey;
    }
  const todayLog = logs.find((l) => l.dateKey === today) || null;
  const latest = logs.findLast(isCheckIn) || null;
  const trainedDays = new Set(sessions.map((s) => s.dateKey));
  // Only days since the athlete started count; days before the account are not rest days.
  const start = profile.scheduleModeHistory?.[0]?.from || today;
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, -i)).filter((d) => d >= start);
  const restDays7 = last7.filter((d) => !trainedDays.has(d)).length;
  return {
    logs: logs.filter((l) => l.dateKey >= from).map((l) => ({ ...l, readiness: readiness(l)?.score ?? null })),
    today: todayLog,
    sync: { linked: phones.length > 0, syncedAt: phones[0]?.syncedAt || null },
    readiness: readiness(latest),
    readinessFrom: latest?.dateKey || null,
    observations: recoveryObservations({ logs, sessions, today }),
    restDays7,
    trackedDays7: last7.length,
    muscles: MUSCLE_KEYS.filter((m) => m !== 'cardio').map((m) => ({ muscle: m, lastDate: lastTrained[m] || null, daysAgo: lastTrained[m] ? diffDays(lastTrained[m], today) : null })),
  };
});

// One check-in per day: saving again updates that day.
export const POST = route(async ({ req, user }) => {
  const body = parse(recoverySchema, await readJson(req));
  const day = { user: user._id, dateKey: body.dateKey };
  const synced = await RecoveryLog.findOne(day).select('device').lean();
  const item = await RecoveryLog.findOneAndUpdate(
    day,
    { $set: { ...body, ...checkInSleep(body.sleepHours, synced?.device), source: 'manual' } },
    { upsert: true, returnDocument: 'after', runValidators: true }
  ).lean();
  return { item };
});

// Removes the check-in. Numbers that came from the phone for that day stay.
export const DELETE = route(async ({ user, url }) => {
  const day = { user: user._id, dateKey: dk.parse(url.searchParams.get('dateKey')) };
  const log = await RecoveryLog.findOne(day).lean();
  if (log?.device?.source) {
    const { sleepHours } = log.device;
    const keep = { ...day, source: 'device', device: { ...log.device, sleepFromDevice: sleepHours != null }, ...(sleepHours == null ? {} : { sleepHours }) };
    await RecoveryLog.replaceOne({ _id: log._id }, keep);
  } else await RecoveryLog.deleteOne(day);
  return { ok: true };
});
