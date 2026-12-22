import { addDays, diffDays, startOfWeek } from '@/lib/dates';
import { dailyWithRolling, summarize } from '@/lib/calc/analytics';
import { attention, CORE_MUSCLES, muscleDays, muscleOf, tally } from '@/lib/calc/muscles';
import { planVsDone } from '@/lib/services/plan';
import { findTemplate, plannedTemplateId } from '@/lib/schedule';
import BodyMeasurement from '@/models/BodyMeasurement';
import PersonalRecord from '@/models/PersonalRecord';
import WorkoutSession from '@/models/WorkoutSession';
import { buildCards, buildQuestions } from './cards';
import { openRecords } from './records';

const WEEKS = 4;

/**
 * Everything the Smart Insights cards and suggested questions need, in one read. The figures stay in
 * the app; `trainingOnly` only changes which questions are offered for the chat.
 */
export async function coachInsights(userId, today, { trainingOnly = false } = {}) {
  const r = await openRecords(userId, today);
  const monday = startOfWeek(today);
  const from = addDays(today, -(WEEKS * 7 - 1));
  const [report, sessions, records, measured, factors, { groups }, program, overrides, doneToday] = await Promise.all([
    r.report(),
    r.sessions(addDays(today, -34), today),
    PersonalRecord.find({ user: userId, type: { $ne: 'volume' }, dateKey: { $gt: addDays(today, -30), $lte: today } }).sort({ dateKey: -1, createdAt: -1 }).select('dateKey exerciseId exerciseName type value reps weightKg').lean(),
    BodyMeasurement.find({ user: userId, dateKey: { $gte: addDays(today, -90), $lte: today }, weightKg: { $ne: null } }).sort({ dateKey: 1, createdAt: 1 }).select('dateKey weightKg').lean(),
    r.factors(),
    r.overload(),
    r.program(),
    r.overrides(today, today),
    WorkoutSession.exists({ user: userId, dateKey: today }),
  ]);
  const between = (a, b) => summarize(sessions.filter((s) => s.dateKey >= a && s.dateKey <= b));
  const recent = sessions.filter((s) => s.dateKey >= from);
  const log = muscleDays(sessions, factors);
  const t = tally(log, from, today);
  // A new athlete's average covers the weeks they have trained, not empty weeks before that.
  const first = log.days[0]?.dateKey || today;
  const weeks = Math.max(1, Math.min(WEEKS, (diffDays(first, today) + 1) / 7));
  const seen = new Set();
  const next = groups
    .flatMap((g) => g.items)
    .filter((i) => i.analysis.status === 'ready' && !i.decision && !seen.has(String(i.exercise._id)) && seen.add(String(i.exercise._id)))
    .map((i) => ({ name: i.exercise.name, from: i.analysis.currentWeight, to: i.analysis.suggestedWeight }));
  const cards = buildCards({
    report,
    lastWeek: { now: between(addDays(monday, -7), addDays(monday, -1)), before: between(addDays(monday, -14), addDays(monday, -8)) },
    plan: await planVsDone(userId, from, today, today, recent),
    balance: {
      ...attention(log, today),
      rows: CORE_MUSCLES.map((m) => ({ muscle: m, direct: muscleOf(t, m).direct / weeks, indirect: muscleOf(t, m).indirect / weeks })).sort((a, b) => b.direct + b.indirect - a.direct - a.indirect),
    },
    records,
    next,
    weights: dailyWithRolling(measured.map((m) => ({ dateKey: m.dateKey, value: m.weightKg }))),
    profile: r.profile,
    today,
    trainingOnly,
  });
  const template = doneToday ? null : findTemplate(program, plannedTemplateId(today, program, r.profile, overrides));
  const { week } = report;
  return { cards, week: { done: week.now.sessions, planned: week.plan.planned }, questions: buildQuestions({ cards, sessionToday: template?.name, workouts: report.sessions }), workouts: report.sessions };
}
