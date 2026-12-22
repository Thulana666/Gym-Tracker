import { route } from '@/lib/api';
import { RANGES } from '@/lib/constants';
import { rangeStart, diffDays } from '@/lib/dates';
import { seriesByPeriod, summarize, muscleVolume, dailyWithRolling, averageBy } from '@/lib/calc/analytics';
import { exerciseFactors } from '@/lib/services/muscles';
import { planVsDone } from '@/lib/services/plan';
import WorkoutSession from '@/models/WorkoutSession';
import BodyMeasurement from '@/models/BodyMeasurement';
import ExerciseStat from '@/models/ExerciseStat';
import Exercise from '@/models/Exercise';

export const GET = route(async ({ user, url, today }) => {
  const range = RANGES.find((r) => r.key === url.searchParams.get('range')) || RANGES[2];
  let from = rangeStart(today, range.days);
  const [sessions, weightsRaw, stats, factors] = await Promise.all([
    WorkoutSession.find({ user: user._id, dateKey: { $gte: from, $lte: today } })
      .sort({ dateKey: 1 })
      .select('dateKey durationSec totals entries bodyweightKg templateId templateName')
      .lean(),
    BodyMeasurement.find({ user: user._id, dateKey: { $gte: from, $lte: today }, weightKg: { $ne: null } })
      .sort({ dateKey: 1, createdAt: 1 })
      .select('dateKey weightKg')
      .lean(),
    ExerciseStat.find({ user: user._id }).sort({ sessions: -1 }).select('exerciseId sessions maxWeight maxE1rm lastDateKey').lean(),
    exerciseFactors(user._id),
  ]);
  const plan = await planVsDone(user._id, from, today, today, sessions);
  if (range.days == null) from = [plan.accountStart, sessions[0]?.dateKey, weightsRaw[0]?.dateKey].filter(Boolean).sort()[0] || today;
  // Averages only count time since the athlete started (or their earliest data), never empty weeks before it.
  const firstData = [plan.accountStart, sessions[0]?.dateKey, weightsRaw[0]?.dateKey].filter(Boolean).sort()[0] || today;
  if (from < firstData) from = firstData;
  const spanDays = Math.max(1, diffDays(from, today) + 1);

  const sum = summarize(sessions);
  const muscles = muscleVolume(sessions, factors);
  const weeksInRange = Math.max(1, spanDays / 7);
  const weights = dailyWithRolling(weightsRaw.map((w) => ({ dateKey: w.dateKey, value: w.weightKg })));

  const exIds = stats.map((s) => s.exerciseId);
  const exDocs = await Exercise.find({ user: user._id, _id: { $in: exIds } }).select('_id name primary key loadType').lean();
  const exBy = new Map(exDocs.map((e) => [String(e._id), e]));

  return {
    range: range.key,
    from,
    today,
    summary: {
      ...sum,
      avgDurationSec: sessions.length ? Math.round(sum.durationSec / sessions.length) : 0,
      planned: plan.planned,
      completedPlanned: plan.completed,
      missed: plan.missed,
      extra: plan.extra,
      completionPct: plan.planned ? Math.round((plan.completed / plan.planned) * 100) : null,
      perWeek: Math.round((sessions.length / weeksInRange) * 10) / 10,
    },
    weekly: seriesByPeriod(sessions, from, today, 'week').map((w) => ({ ...w, muscles: undefined })),
    monthly: seriesByPeriod(sessions, from, today, 'month').map((w) => ({ ...w, muscles: undefined })),
    consistencyWeeks: plan.weeks,
    muscles: Object.entries(muscles).map(([muscle, v]) => ({
      muscle,
      ...v,
      directPerWeek: Math.round((v.direct / weeksInRange) * 10) / 10,
      indirectPerWeek: Math.round((v.indirect / weeksInRange) * 10) / 10,
    })),
    weight: {
      points: weights,
      weekly: averageBy(weights.map((w) => ({ dateKey: w.dateKey, value: w.value })), 'week'),
      monthly: averageBy(weights.map((w) => ({ dateKey: w.dateKey, value: w.value })), 'month'),
      change: weights.length >= 2 ? Math.round((weights[weights.length - 1].value - weights[0].value) * 100) / 100 : null,
      latest: weights[weights.length - 1]?.value ?? null,
      target: plan.profile.targetWeightKg ?? null,
    },
    tracked: stats.map((s) => ({ ...s, exercise: exBy.get(String(s.exerciseId)) })).filter((s) => s.exercise),
  };
});
