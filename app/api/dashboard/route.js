import { route } from '@/lib/api';
import { KEY_LIFTS, MUSCLE_KEYS } from '@/lib/constants';
import { addDays, startOfWeek, rangeKeys, diffDays } from '@/lib/dates';
import { plannedTemplateId, findTemplate, estimateMinutes, plannedSets, exerciseCount, gymClosed } from '@/lib/schedule';
import { summarize } from '@/lib/calc/analytics';
import { readiness, isCheckIn } from '@/lib/calc/recovery';
import { getActiveProgram } from '@/lib/seed';
import { loadProfile } from '@/lib/services/account';
import { overridesMap } from '@/lib/services/program';
import { statToBests } from '@/lib/services/workouts';
import { getInsights } from '@/lib/services/insights';
import { workingParts } from '@/lib/calc/sets';
import WorkoutSession from '@/models/WorkoutSession';
import BodyMeasurement from '@/models/BodyMeasurement';
import RecoveryLog from '@/models/RecoveryLog';
import ExerciseStat from '@/models/ExerciseStat';
import Exercise from '@/models/Exercise';
import CardioSession from '@/models/CardioSession';

const MEASURE_KEYS = ['chest', 'shoulders', 'waist', 'bicepL', 'bicepR', 'thighL', 'thighR', 'calfL', 'calfR'];

export const GET = route(async ({ user, today }) => {
  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 6);
  const [program, profile, overrides] = await Promise.all([
    getActiveProgram(user._id),
    loadProfile(user._id, today),
    overridesMap(user._id, weekStart, weekEnd),
  ]);

  const [weekSessions, recentSessions, measurements, recovery, stats, keyEx, weekCardio] = await Promise.all([
    WorkoutSession.find({ user: user._id, dateKey: { $gte: weekStart, $lte: weekEnd } }).select('dateKey templateName durationSec totals prCount entries').lean(),
    WorkoutSession.find({ user: user._id, dateKey: { $gte: addDays(today, -20) } }).select('dateKey entries').lean(),
    BodyMeasurement.find({ user: user._id }).sort({ dateKey: 1, createdAt: 1 }).lean(),
    RecoveryLog.find({ user: user._id, dateKey: { $gte: addDays(today, -13) } }).sort({ dateKey: -1 }).lean(),
    ExerciseStat.find({ user: user._id }).lean(),
    Exercise.find({ user: user._id, key: { $in: KEY_LIFTS } }).select('_id key name loadType').lean(),
    CardioSession.find({ user: user._id, dateKey: { $gte: weekStart, $lte: weekEnd } }).select('dateKey minutes').lean(),
  ]);

  // Today
  const todayTid = plannedTemplateId(today, program, profile, overrides);
  const t = findTemplate(program, todayTid);
  const doneToday = weekSessions.filter((s) => s.dateKey === today);
  const todayPlan = t
    ? {
        templateId: String(t._id),
        name: t.name,
        focus: t.focus,
        exercises: exerciseCount(t),
        sets: plannedSets(t),
        minutes: estimateMinutes(t),
        cardio: t.cardio,
        sections: [...new Set(t.blocks.map((b) => b.section).filter(Boolean))],
      }
    : null;

  // Week strip. Nothing was planned before the account existed.
  const accountStart = profile.scheduleModeHistory?.[0]?.from || weekStart;
  const week = rangeKeys(weekStart, weekEnd).map((d) => {
    const tid = d < accountStart ? null : plannedTemplateId(d, program, profile, overrides);
    const tt = findTemplate(program, tid);
    const done = weekSessions.filter((s) => s.dateKey === d);
    return { dateKey: d, planned: tt ? tt.name : null, closed: gymClosed(d), done: done.length > 0, pr: done.some((s) => s.prCount > 0), sessions: done.map(({ templateName, durationSec, totals, prCount }) => ({ templateName, durationSec, totals, prCount })) };
  });
  const plannedThisWeek = week.filter((d) => d.planned).length;
  const sum = summarize(weekSessions);

  // Body
  const latestWith = (k) => [...measurements].reverse().find((m) => m[k] != null);
  const firstWith = (k) => measurements.find((m) => m[k] != null);
  const latestWeight = latestWith('weightKg');
  const body = {
    weightKg: latestWeight?.weightKg ?? null,
    weightDate: latestWeight?.dateKey ?? null,
    startWeightKg: profile.startWeightKg ?? firstWith('weightKg')?.weightKg ?? null,
    targetWeightKg: profile.targetWeightKg ?? null,
    heightCm: profile.heightCm,
    bmi: latestWeight?.weightKg && profile.heightCm ? Math.round((latestWeight.weightKg / (profile.heightCm / 100) ** 2) * 10) / 10 : null,
    bodyFatPct: latestWith('bodyFatPct')?.bodyFatPct ?? null,
    skeletalMuscleKg: latestWith('skeletalMuscleKg')?.skeletalMuscleKg ?? null,
    measures: Object.fromEntries(
      MEASURE_KEYS.map((k) => {
        const l = latestWith(k);
        const f = firstWith(k);
        return [k, l ? { value: l[k], first: f[k], dateKey: l.dateKey, firstDate: f.dateKey } : null];
      })
    ),
    weights: measurements.filter((m) => m.weightKg != null && m.dateKey >= addDays(today, -89)).map((m) => ({ dateKey: m.dateKey, value: m.weightKg })),
  };

  // Strength
  const statBy = new Map(stats.map((s) => [String(s.exerciseId), s]));
  const lifts = KEY_LIFTS.map((k) => keyEx.find((e) => e.key === k))
    .filter(Boolean)
    .map((e) => ({ exercise: e, bests: statToBests(statBy.get(String(e._id))) }));

  // Recovery
  const latest = recovery.find(isCheckIn) || null;
  const lastNight = recovery.find((l) => l.sleepHours != null && l.dateKey >= addDays(today, -1)) || latest;
  const lastTrained = {};
  for (const s of recentSessions)
    for (const p of workingParts(s)) {
      const m = p.exercise.primary;
      if (!lastTrained[m] || s.dateKey > lastTrained[m]) lastTrained[m] = s.dateKey;
    }
  // Days so far this week without training; today only counts once it is a planned rest day.
  const restDaysThisWeek = week.filter((d) => !d.done && (d.dateKey < today || (d.dateKey === today && !d.planned))).length;

  let insights = [];
  try {
    insights = (await getInsights(user._id, today)).slice(0, 4);
  } catch (e) {
    console.error('[dashboard insights]', e);
  }

  return {
    today,
    profile: {
      name: profile.name,
      brand: profile.brand,
      goal: profile.goal,
      scheduleMode: profile.scheduleMode,
      avatarFileId: profile.avatarFileId || null,
      units: profile.units,
      programName: program.name,
    },
    todayPlan,
    todayClosed: gymClosed(today),
    doneToday: doneToday.map((s) => ({ _id: s._id, templateName: s.templateName, totals: s.totals, durationSec: s.durationSec })),
    week,
    weekly: {
      ...sum,
      planned: plannedThisWeek,
      consistency: plannedThisWeek ? Math.min(100, Math.round((sum.sessions / plannedThisWeek) * 100)) : null,
      cardioMinutes: weekCardio.reduce((a, c) => a + (c.minutes || 0), 0),
    },
    body,
    lifts,
    recovery: {
      latest,
      readiness: readiness(latest),
      lastSleep: lastNight?.sleepHours ?? null,
      restDaysThisWeek,
      muscles: MUSCLE_KEYS.filter((m) => m !== 'cardio').map((m) => ({ muscle: m, lastDate: lastTrained[m] || null, daysAgo: lastTrained[m] ? diffDays(lastTrained[m], today) : null })),
    },
    insights,
  };
});
