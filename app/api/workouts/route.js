import { route, readJson, parse } from '@/lib/api';
import { sessionSchema, dateKey as dk } from '@/lib/validators';
import { createSession, previousOf } from '@/lib/services/workouts';
import { evaluateAchievements } from '@/lib/services/achievements';
import WorkoutSession from '@/models/WorkoutSession';
import PersonalRecord from '@/models/PersonalRecord';

export const GET = route(async ({ user, url }) => {
  const filter = { user: user._id };
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');
  if (from || to) filter.dateKey = {};
  if (from) filter.dateKey.$gte = dk.parse(from);
  if (to) filter.dateKey.$lte = dk.parse(to);
  const templateId = url.searchParams.get('templateId');
  if (templateId && /^[a-f0-9]{24}$/i.test(templateId)) filter.templateId = templateId;
  const q = (url.searchParams.get('q') || '').trim().slice(0, 60);
  if (q) {
    const rx = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    filter.$or = [{ templateName: rx }, { 'entries.exercises.name': rx }, { notes: rx }];
  }
  const limit = Math.min(200, Number(url.searchParams.get('limit')) || 50);
  const workouts = await WorkoutSession.find(filter)
    .sort({ dateKey: -1, startedAt: -1 })
    .limit(limit)
    .select('dateKey templateName templateId startedAt durationSec totals prCount scheduleMode notes entries.exercises.name entries.skipped cardio')
    .lean();
  return {
    workouts: workouts.map((w) => ({
      ...w,
      exerciseNames: [...new Set((w.entries || []).filter((e) => !e.skipped).flatMap((e) => (e.exercises || []).map((x) => x.name)))],
      entries: undefined,
    })),
  };
});

export const POST = route(async ({ req, user, today }) => {
  const body = parse(sessionSchema, await readJson(req));
  const { session, created } = await createSession(user._id, body);
  const [prs, previous, ach] = await Promise.all([
    PersonalRecord.find({ user: user._id, sessionId: session._id }).lean(),
    previousOf(user._id, session),
    created ? evaluateAchievements(user._id, today) : Promise.resolve({ fresh: [] }),
  ]);
  return { session, prs, previous, created, newAchievements: ach.fresh };
});
