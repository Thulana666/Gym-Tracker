import { route, readJson, notFound } from '@/lib/api';
import { z } from 'zod';
import { dateKey } from '@/lib/validators';
import { MEALS } from '@/lib/constants';
import SavedMeal from '@/models/SavedMeal';
import NutritionLog from '@/models/NutritionLog';

const schema = z.object({ dateKey, meal: z.enum(MEALS.map((m) => m.key)).optional() });

// Logs every item of a saved meal to a day.
export const POST = route(async ({ req, user, params }) => {
  const body = schema.parse(await readJson(req));
  const meal = await SavedMeal.findOne({ _id: params.id, user: user._id }).lean();
  if (!meal) throw notFound('Meal');
  const docs = meal.items.map((it) => ({ ...it, user: user._id, kind: 'food', dateKey: body.dateKey, meal: body.meal || meal.meal }));
  await NutritionLog.insertMany(docs);
  return { ok: true, count: docs.length };
});
