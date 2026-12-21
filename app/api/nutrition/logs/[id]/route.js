import { route, readJson, notFound } from '@/lib/api';
import { z } from 'zod';
import NutritionLog from '@/models/NutritionLog';

const updateSchema = z.object({
  grams: z.number().min(0).max(5000),
  meal: z.string().max(20).optional(),
});

// Changing the quantity rescales the stored macro snapshot proportionally.
export const PUT = route(async ({ req, user, params }) => {
  const body = updateSchema.parse(await readJson(req));
  const log = await NutritionLog.findOne({ _id: params.id, user: user._id });
  if (!log || log.kind !== 'food') throw notFound('Entry');
  if (log.grams > 0) {
    const k = body.grams / log.grams;
    for (const f of ['kcal', 'protein', 'carbs', 'fat', 'fibre']) log[f] = Math.round((log[f] || 0) * k * 10) / 10;
  }
  log.grams = body.grams;
  if (body.meal) log.meal = body.meal;
  await log.save();
  return { item: log.toObject() };
});

export const DELETE = route(async ({ user, params }) => {
  const res = await NutritionLog.deleteOne({ _id: params.id, user: user._id });
  if (!res.deletedCount) throw notFound('Entry');
  return { ok: true };
});
