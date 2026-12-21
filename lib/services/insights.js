import { addDays } from '@/lib/dates';
import { buildInsights } from '@/lib/calc/insights';
import { recoveryObservations } from '@/lib/calc/recovery';
import { planVsDone } from '@/lib/services/plan';
import { programOverload } from '@/lib/services/overload';
import WorkoutSession from '@/models/WorkoutSession';
import BodyMeasurement from '@/models/BodyMeasurement';
import RecoveryLog from '@/models/RecoveryLog';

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
  const recovery = recoveryObservations({ logs, sessions: sessions.filter((s) => s.dateKey >= addDays(today, -13)), today }).map((o) => ({
    kind: o.tone === 'attention' ? 'recommendation' : 'measured',
    tone: o.tone,
    title: 'Recovery',
    text: o.text,
  }));
  return [...insights, ...recovery];
}

