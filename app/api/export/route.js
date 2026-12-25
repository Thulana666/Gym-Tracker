import { route } from '@/lib/api';
import { HttpError } from '@/lib/errors';
import { BACKUP_APP_ID } from '@/lib/constants';
import * as M from '@/models';

const BACKUP = [
  ['profile', M.Profile],
  ['exercises', M.Exercise],
  ['programs', M.Program],
  ['scheduleOverrides', M.ScheduleOverride],
  ['workouts', M.WorkoutSession],
  ['recommendations', M.Recommendation],
  ['measurements', M.BodyMeasurement],
  ['photos', M.ProgressPhoto],
  ['foods', M.Food],
  ['nutritionLogs', M.NutritionLog],
  ['savedMeals', M.SavedMeal],
  ['mealPlans', M.MealPlan],
  ['cardio', M.CardioSession],
  ['recovery', M.RecoveryLog],
  ['achievements', M.Achievement],
];

const csvCell = (v) => {
  if (v == null) return '';
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (header, rows) => [header.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n');

async function workoutsCsv(userId) {
  const sessions = await M.WorkoutSession.find({ user: userId }).sort({ dateKey: 1, startedAt: 1 }).lean();
  const rows = [];
  for (const s of sessions)
    for (const e of s.entries || [])
      (e.sets || []).forEach((set, si) =>
        (set.parts || []).forEach((p, pi) =>
          (p.stages || []).forEach((st, sti) =>
            rows.push([
              s.dateKey,
              s.templateName,
              e.section,
              e.exercises?.[pi]?.name,
              e.kind,
              si + 1,
              set.isWarmup ? 'yes' : 'no',
              set.completed ? 'yes' : 'no',
              sti === 0 ? 'main' : `drop ${sti}`,
              st.weightKg,
              st.reps,
              p.rir,
              p.rpe,
              set.notes,
            ])
          )
        )
      );
  return toCsv(['date', 'workout', 'section', 'exercise', 'kind', 'set', 'warmup', 'completed', 'stage', 'weight_kg', 'reps', 'rir', 'rpe', 'notes'], rows);
}

async function simpleCsv(Model, userId, fields, nested) {
  const items = (await Model.find({ user: userId }).sort({ dateKey: 1 }).lean()).map((i) => ({ ...i[nested], ...i }));
  return toCsv(fields, items.map((i) => fields.map((f) => i[f])));
}

export const GET = route(async ({ user, url, today }) => {
  const format = url.searchParams.get('format') || 'json';
  if (format === 'json') {
    const data = { app: BACKUP_APP_ID, version: 1, exportedAt: new Date().toISOString(), email: user.email, collections: {} };
    for (const [name, Model] of BACKUP) {
      const filter = name === 'foods' ? { user: user._id } : { user: user._id };
      data.collections[name] = await Model.find(filter).lean();
    }
    return new Response(JSON.stringify(data, null, 1), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="666-fitness-backup-${today}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  }
  if (format !== 'csv') throw new HttpError(400, 'Unknown export format.');
  const type = url.searchParams.get('type') || 'workouts';
  let csv;
  if (type === 'workouts') csv = await workoutsCsv(user._id);
  else if (type === 'measurements')
    csv = await simpleCsv(M.BodyMeasurement, user._id, ['dateKey', 'weightKg', 'chest', 'shoulders', 'waist', 'hips', 'neck', 'bicepL', 'bicepR', 'forearmL', 'forearmR', 'thighL', 'thighR', 'calfL', 'calfR', 'bodyFatPct', 'skeletalMuscleKg', 'fatMassKg', 'leanMassKg', 'notes']);
  else if (type === 'nutrition') csv = await simpleCsv(M.NutritionLog, user._id, ['dateKey', 'kind', 'meal', 'name', 'grams', 'kcal', 'protein', 'carbs', 'fat', 'fibre', 'waterMl']);
  else if (type === 'cardio') csv = await simpleCsv(M.CardioSession, user._id, ['dateKey', 'type', 'minutes', 'distanceKm', 'speedKmh', 'inclinePct', 'avgHr', 'maxHr', 'calories', 'intensity', 'notes']);
  else if (type === 'recovery') csv = await simpleCsv(M.RecoveryLog, user._id, ['dateKey', 'sleepHours', 'sleepQuality', 'soreness', 'fatigue', 'energy', 'stress', 'restDay', 'notes', 'steps', 'hrAvg', 'hrMin', 'hrMax', 'restingHr', 'hrvMs', 'totalKcal', 'activeKcal'], 'device');
  else throw new HttpError(400, 'Unknown CSV type.');
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="666-fitness-${type}-${today}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
});
