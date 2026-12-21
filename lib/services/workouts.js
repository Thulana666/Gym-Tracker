import mongoose from 'mongoose';
import WorkoutSession from '@/models/WorkoutSession';
import PersonalRecord from '@/models/PersonalRecord';
import Exercise from '@/models/Exercise';
import CardioSession from '@/models/CardioSession';
import ExerciseStat from '@/models/ExerciseStat';
import { computePRTimeline } from '@/lib/calc/prs';
import { sessionTotals } from '@/lib/calc/sets';
import { HttpError } from '@/lib/errors';

export function exerciseIdsOf(session) {
  const ids = new Set();
  for (const e of session?.entries || []) for (const x of e.exercises || []) if (x.exerciseId) ids.add(String(x.exerciseId));
  return [...ids];
}

async function assertOwnsExercises(userId, ids) {
  if (!ids.length) return;
  const count = await Exercise.countDocuments({ user: userId, _id: { $in: ids } });
  if (count !== ids.length) throw new HttpError(400, 'Session references exercises that are not in your library.');
}

function normalise(payload) {
  const entries = (payload.entries || []).map((e, i) => ({
    ...e,
    order: i,
    sets: (e.sets || []).map((s, j) => ({
      ...s,
      setNumber: j + 1,
      completedAt: s.completedAt ? new Date(s.completedAt) : undefined,
      parts: (s.parts || []).slice(0, e.exercises.length),
    })),
  }));
  const doc = { ...payload, entries };
  if (payload.startedAt) doc.startedAt = new Date(payload.startedAt);
  if (payload.endedAt) doc.endedAt = new Date(payload.endedAt);
  if (doc.startedAt && Number.isNaN(doc.startedAt.getTime())) throw new HttpError(400, 'Invalid start time.');
  doc.totals = sessionTotals(doc);
  return doc;
}

/** Rebuilds PR events for the given exercises from the full history, oldest → newest. */
export async function rebuildPRs(userId, exerciseIds) {
  const touched = new Set();
  for (const id of exerciseIds) {
    const sessions = await WorkoutSession.find({ user: userId, 'entries.exercises.exerciseId': id })
      .sort({ startedAt: 1 })
      .select('dateKey startedAt bodyweightKg entries')
      .lean();
    const { events, bests } = computePRTimeline(sessions, id);
    await PersonalRecord.deleteMany({ user: userId, exerciseId: id });
    if (events.length) await PersonalRecord.insertMany(events.map((e) => ({ ...e, user: userId })));
    if (bests.hasHistory) {
      await ExerciseStat.updateOne(
        { user: userId, exerciseId: id },
        {
          $set: {
            maxWeight: bests.maxWeight,
            maxWeightReps: bests.maxWeightReps,
            maxE1rm: bests.maxE1rm,
            maxVolume: bests.maxVolume,
            maxSets: bests.maxSets,
            sessions: bests.sessions,
            repBest: Object.entries(bests.repBest).map(([w, r]) => ({ weightKg: Number(w), reps: r })),
            firstDateKey: sessions[0]?.dateKey,
            lastDateKey: sessions[sessions.length - 1]?.dateKey,
          },
        },
        { upsert: true }
      );
    } else {
      await ExerciseStat.deleteOne({ user: userId, exerciseId: id });
    }
    sessions.forEach((s) => touched.add(String(s._id)));
  }
  if (touched.size) {
    const ids = [...touched].map((x) => new mongoose.Types.ObjectId(x));
    const counts = await PersonalRecord.aggregate([
      { $match: { user: new mongoose.Types.ObjectId(String(userId)), sessionId: { $in: ids } } },
      { $group: { _id: '$sessionId', n: { $sum: 1 } } },
    ]);
    const map = new Map(counts.map((c) => [String(c._id), c.n]));
    await WorkoutSession.bulkWrite(
      ids.map((id) => ({ updateOne: { filter: { _id: id }, update: { $set: { prCount: map.get(String(id)) || 0 } } } }))
    );
  }
}

async function syncCardio(userId, session) {
  await CardioSession.deleteMany({ user: userId, sessionId: session._id });
  if (session.cardio?.type && session.cardio?.minutes) {
    await CardioSession.create({ ...session.cardio, user: userId, dateKey: session.dateKey, sessionId: session._id, source: 'workout' });
  }
}

/** Idempotent create: replaying the same clientId never duplicates or overwrites. */
export async function createSession(userId, payload) {
  const doc = normalise(payload);
  const ids = exerciseIdsOf(doc);
  await assertOwnsExercises(userId, ids);
  const res = await WorkoutSession.findOneAndUpdate(
    { user: userId, clientId: payload.clientId },
    { $setOnInsert: { ...doc, user: userId } },
    { upsert: true, returnDocument: 'after', includeResultMetadata: true, runValidators: true }
  );
  const created = !res.lastErrorObject?.updatedExisting;
  const session = res.value;
  if (created) {
    await rebuildPRs(userId, ids);
    await syncCardio(userId, session);
  }
  return { session: await WorkoutSession.findById(session._id).lean(), created };
}

export async function updateSession(userId, id, payload) {
  const existing = await WorkoutSession.findOne({ _id: id, user: userId }).lean();
  if (!existing) throw new HttpError(404, 'Workout not found.');
  const merged = normalise({ ...existing, ...payload, startedAt: payload.startedAt || existing.startedAt, endedAt: payload.endedAt || existing.endedAt });
  const ids = exerciseIdsOf(merged);
  await assertOwnsExercises(userId, ids);
  const set = {
    templateName: merged.templateName,
    dateKey: merged.dateKey,
    startedAt: merged.startedAt,
    endedAt: merged.endedAt,
    durationSec: merged.durationSec,
    bodyweightKg: merged.bodyweightKg,
    notes: merged.notes,
    entries: merged.entries,
    totals: merged.totals,
    cardio: merged.cardio || null,
  };
  await WorkoutSession.updateOne({ _id: id, user: userId }, { $set: set }, { runValidators: true });
  await rebuildPRs(userId, [...new Set([...exerciseIdsOf(existing), ...ids])]);
  const session = await WorkoutSession.findById(id).lean();
  await syncCardio(userId, session);
  return session;
}

export async function deleteSession(userId, id) {
  const existing = await WorkoutSession.findOneAndDelete({ _id: id, user: userId }).lean();
  if (!existing) throw new HttpError(404, 'Workout not found.');
  await CardioSession.deleteMany({ user: userId, sessionId: existing._id });
  await PersonalRecord.deleteMany({ user: userId, sessionId: existing._id });
  await rebuildPRs(userId, exerciseIdsOf(existing));
}

export async function duplicateSession(userId, id, { dateKey, clientId }) {
  const src = await WorkoutSession.findOne({ _id: id, user: userId }).lean();
  if (!src) throw new HttpError(404, 'Workout not found.');
  const start = new Date(src.startedAt);
  const [y, m, d] = dateKey.split('-').map(Number);
  const newStart = new Date(start);
  newStart.setFullYear(y, m - 1, d);
  const { _id, createdAt, updatedAt, prCount, ...rest } = src;
  return createSession(userId, {
    ...rest,
    clientId,
    dateKey,
    startedAt: newStart.toISOString(),
    endedAt: new Date(newStart.getTime() + (src.durationSec || 0) * 1000).toISOString(),
    notes: rest.notes ? `${rest.notes} (copied from ${src.dateKey})` : `Copied from ${src.dateKey}`,
  });
}

/** ExerciseStat document → the bests shape used by lib/calc/prs.js */
export function statToBests(stat) {
  if (!stat) return { hasHistory: false, maxWeight: 0, maxWeightReps: 0, maxE1rm: 0, maxVolume: 0, maxSets: 0, repBest: {}, sessions: 0 };
  return {
    hasHistory: true,
    maxWeight: stat.maxWeight || 0,
    maxWeightReps: stat.maxWeightReps || 0,
    maxE1rm: stat.maxE1rm || 0,
    maxVolume: stat.maxVolume || 0,
    maxSets: stat.maxSets || 0,
    sessions: stat.sessions || 0,
    repBest: Object.fromEntries((stat.repBest || []).map((r) => [Number(r.weightKg).toFixed(2), r.reps])),
    lastDateKey: stat.lastDateKey,
    firstDateKey: stat.firstDateKey,
  };
}

/** Previous session of the same template, for the "compared with last time" summary. */
export async function previousOf(userId, session) {
  if (!session.templateId) return null;
  return WorkoutSession.findOne({ user: userId, templateId: session.templateId, startedAt: { $lt: session.startedAt } })
    .sort({ startedAt: -1 })
    .select('dateKey durationSec totals prCount')
    .lean();
}

