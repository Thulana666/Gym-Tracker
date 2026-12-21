import { route, readJson, parse } from '@/lib/api';
import { foodSchema } from '@/lib/validators';
import { ensureFoods } from '@/lib/seed';
import Food from '@/models/Food';

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const GET = route(async ({ user, url }) => {
  await ensureFoods();
  const q = (url.searchParams.get('q') || '').trim().slice(0, 60);
  const filter = { $or: [{ user: null }, { user: user._id }] };
  if (q) filter.name = { $regex: escape(q), $options: 'i' };
  const category = url.searchParams.get('category');
  if (category) filter.category = category;
  const items = await Food.find(filter).sort({ user: -1, name: 1 }).limit(80).lean();
  return { items };
});

export const POST = route(async ({ req, user }) => {
  const body = parse(foodSchema, await readJson(req));
  const item = await Food.create({ ...body, user: user._id });
  return { item: item.toObject() };
});
