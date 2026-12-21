import mongoose from 'mongoose';
import { route, readJson } from '@/lib/api';
import { HttpError } from '@/lib/errors';
import { BACKUP_APP_IDS } from '@/lib/constants';
import { rebuildPRs, exerciseIdsOf } from '@/lib/services/workouts';
import * as M from '@/models';

const MAP = {
  profile: M.Profile,
  exercises: M.Exercise,
  programs: M.Program,
  scheduleOverrides: M.ScheduleOverride,
  workouts: M.WorkoutSession,
  recommendations: M.Recommendation,
  measurements: M.BodyMeasurement,
  photos: M.ProgressPhoto,
  foods: M.Food,
  nutritionLogs: M.NutritionLog,
  savedMeals: M.SavedMeal,
  mealPlans: M.MealPlan,
  cardio: M.CardioSession,
  recovery: M.RecoveryLog,
  achievements: M.Achievement,
};

/**
 * Restores a JSON backup by upserting each document by _id, always re-assigning it to the
 * signed-in user. Existing records with the same id are replaced; nothing else is deleted.
 * Progress photo files are not part of the JSON backup.
 */
export const POST = route(async ({ req, user }) => {
  const data = await readJson(req);
  if (!BACKUP_APP_IDS.includes(data?.app) || typeof data.collections !== 'object') throw new HttpError(400, 'This is not a 666 Fitness backup file.');
  const counts = {};
  const uid = new mongoose.Types.ObjectId(String(user._id));
  for (const [name, Model] of Object.entries(MAP)) {
    let docs = data.collections[name];
    if (!Array.isArray(docs)) continue;
    if (name === 'photos') docs = []; // image bytes are not in the backup
    if (name === 'profile') {
      const p = docs[0];
      if (p) {
        const { _id, user: _u, createdAt, updatedAt, ...rest } = p;
        await M.Profile.updateOne({ user: uid }, { $set: rest }, { upsert: true });
        counts.profile = 1;
      }
      continue;
    }
    if (name === 'programs' && docs.some((d) => d.isActive)) await M.Program.updateMany({ user: uid }, { $set: { isActive: false } });
    const ops = [];
    for (const d of docs.slice(0, 20000)) {
      if (!d?._id || !/^[a-f0-9]{24}$/i.test(String(d._id))) continue;
      const { _id, ...rest } = d;
      const doc = new Model({ ...rest, _id, user: uid });
      const err = doc.validateSync();
      if (err) continue;
      ops.push({ replaceOne: { filter: { _id: doc._id, user: uid }, replacement: doc.toObject(), upsert: true } });
    }
    if (ops.length) {
      try {
        await Model.bulkWrite(ops, { ordered: false });
      } catch (e) {
        if (e?.code !== 11000 && !e?.writeErrors) throw e;
      }
    }
    counts[name] = ops.length;
  }
  const sessions = await M.WorkoutSession.find({ user: uid }).select('entries').lean();
  const ids = [...new Set(sessions.flatMap((s) => exerciseIdsOf(s)))];
  await rebuildPRs(uid, ids);
  return { ok: true, counts };
});
