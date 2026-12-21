import { route, readJson, parse } from '@/lib/api';
import { mealPlanSchema } from '@/lib/validators';
import { HttpError } from '@/lib/errors';
import MealPlan from '@/models/MealPlan';
import SavedMeal from '@/models/SavedMeal';

export const GET = route(async ({ user }) => {
  const plan = (await MealPlan.findOne({ user: user._id }).lean()) || { days: {} };
  return { plan };
});

export const PUT = route(async ({ req, user }) => {
  const body = parse(mealPlanSchema, await readJson(req));
  const ids = new Set(Object.values(body.days).flat().map((s) => s.savedMealId));
  if (ids.size && (await SavedMeal.countDocuments({ user: user._id, _id: { $in: [...ids] } })) !== ids.size) {
    throw new HttpError(400, 'The plan references meals that do not exist.');
  }
  const plan = await MealPlan.findOneAndUpdate({ user: user._id }, { $set: { days: body.days } }, { upsert: true, returnDocument: 'after' }).lean();
  return { plan };
});
