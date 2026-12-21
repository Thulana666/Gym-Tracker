import { route, readJson, parse } from '@/lib/api';
import { applyPlanSchema } from '@/lib/validators';
import { HttpError } from '@/lib/errors';
import { weekdayOf } from '@/lib/dates';
import MealPlan from '@/models/MealPlan';
import SavedMeal from '@/models/SavedMeal';
import NutritionLog from '@/models/NutritionLog';

// Logs the weekday's planned meals onto the chosen date.
export const POST = route(async ({ req, user }) => {
  const { dateKey } = parse(applyPlanSchema, await readJson(req));
  const plan = await MealPlan.findOne({ user: user._id }).lean();
  const slots = plan?.days?.[weekdayOf(dateKey)] || [];
  if (!slots.length) throw new HttpError(400, 'No meals are planned for that weekday.');
  const meals = await SavedMeal.find({ user: user._id, _id: { $in: slots.map((s) => s.savedMealId) } }).lean();
  const byId = new Map(meals.map((m) => [String(m._id), m]));
  const docs = slots.flatMap((s) => (byId.get(String(s.savedMealId))?.items || []).map((it) => ({ ...it, user: user._id, kind: 'food', dateKey, meal: s.meal })));
  if (docs.length) await NutritionLog.insertMany(docs);
  return { ok: true, count: docs.length };
});
