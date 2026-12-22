import { addDays } from '@/lib/dates';
import { buildReport } from '@/lib/calc/assistant';
import { buildInsights } from '@/lib/calc/insights';
import { recoveryObservations } from '@/lib/calc/recovery';
import { sessionTotals } from '@/lib/calc/sets';
import { planVsDone } from '@/lib/services/plan';
import { programOverload } from '@/lib/services/overload';
import { exerciseFactors } from '@/lib/services/muscles';
import WorkoutSession from '@/models/WorkoutSession';
import BodyMeasurement from '@/models/BodyMeasurement';
import RecoveryLog from '@/models/RecoveryLog';
import PersonalRecord from '@/models/PersonalRecord';

const checkInItems = (logs, sessions, today) =>
  recoveryObservations({ logs, sessions: sessions.filter((s) => s.dateKey >= addDays(today, -13)), today }).map((o) => ({
    kind: o.tone === 'attention' ? 'recommendation' : 'measured',
    tone: o.tone,
    title: 'Recovery',
    text: o.text,
  }));

export async function getInsights(userId, today) {
  const from = addDays(today, -84);
  const [sessions, weights, logs, overload] = await Promise.all([
    WorkoutSession.find({ user: userId, dateKey: { $gte: from } }).sort({ dateKey: 1 }).select('dateKey bodyweightKg entries').lean(),
    BodyMeasurement.find({ user: userId, dateKey: { $gte: addDays(today, -60) }, weightKg: { $ne: null } }).select('dateKey weightKg').lean(),
    RecoveryLog.find({ user: userId, dateKey: { $gte: addDays(today, -14) } }).lean(),
    programOverload(userId, today),
  ]);
  const recent = sessions.filter((s) => s.dateKey >= addDays(today, -27));
  const plan = await planVsDone(userId, addDays(today, -27), today, today, recent);
  const insights = buildInsights({ sessions, weights, profile: plan.profile, today, plan, progressionTargets: overload.targets });
  return [...insights, ...checkInItems(logs, sessions, today)];
}

/**
 * The grouped Smart Insights report over the last three months. `trainingOnly` leaves out recovery
 * check-ins and the body weight that otherwise counts towards the volume of bodyweight exercises.
 */
export async function getReport(userId, today, { trainingOnly = false } = {}) {
  const from = addDays(today, -91);
  const range = { $gte: from, $lte: today };
  const [logged, prs, logs, overload, factors] = await Promise.all([
    WorkoutSession.find({ user: userId, dateKey: range }).sort({ dateKey: 1, startedAt: 1 }).select('dateKey durationSec totals prCount bodyweightKg entries').lean(),
    PersonalRecord.find({ user: userId, dateKey: range }).select('dateKey exerciseName type').lean(),
    trainingOnly ? [] : RecoveryLog.find({ user: userId, dateKey: { $gte: addDays(today, -13), $lte: today } }).lean(),
    programOverload(userId, today),
    exerciseFactors(userId),
  ]);
  const sessions = trainingOnly ? logged.map((s) => ({ ...s, totals: sessionTotals({ ...s, bodyweightKg: 0 }) })) : logged;
  const plan = await planVsDone(userId, from, today, today, sessions);
  return buildReport({ sessions, days: plan.days, prs, overload, factors, checkIns: trainingOnly ? [] : checkInItems(logs, sessions, today), units: plan.profile.units, today });
}

