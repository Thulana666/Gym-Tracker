import { route, readJson, parse } from '@/lib/api';
import { savedMealSchema } from '@/lib/validators';
import SavedMeal from '@/models/SavedMeal';

export const GET = route(async ({ user }) => ({
  items: await SavedMeal.find({ user: user._id }).sort({ favorite: -1, name: 1 }).lean(),
}));

export const POST = route(async ({ req, user }) => {
  const body = parse(savedMealSchema, await readJson(req));
  const item = await SavedMeal.create({ ...body, user: user._id });
  return { item: item.toObject() };
});
