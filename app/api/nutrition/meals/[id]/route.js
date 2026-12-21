import { route, readJson, parse, notFound } from '@/lib/api';
import { savedMealSchema, patchOf } from '@/lib/validators';
import SavedMeal from '@/models/SavedMeal';
import MealPlan from '@/models/MealPlan';
import { WEEKDAYS } from '@/lib/constants';

export const PUT = route(async ({ req, user, params }) => {
  const body = parse(patchOf(savedMealSchema), await readJson(req));
  const item = await SavedMeal.findOneAndUpdate({ _id: params.id, user: user._id }, { $set: body }, { returnDocument: 'after', runValidators: true }).lean();
  if (!item) throw notFound('Meal');
  return { item };
});

export const DELETE = route(async ({ user, params }) => {
  const res = await SavedMeal.deleteOne({ _id: params.id, user: user._id });
  if (!res.deletedCount) throw notFound('Meal');
  const pull = Object.fromEntries(WEEKDAYS.map((d) => [`days.${d}`, { savedMealId: params.id }]));
  await MealPlan.updateOne({ user: user._id }, { $pull: pull });
  return { ok: true };
});
