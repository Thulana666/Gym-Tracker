import { route, readJson, parse, notFound } from '@/lib/api';
import { foodSchema, patchOf } from '@/lib/validators';
import Food from '@/models/Food';

// Only custom foods can be edited or deleted; built-ins are shared reference data.
export const PUT = route(async ({ req, user, params }) => {
  const body = parse(patchOf(foodSchema), await readJson(req));
  const item = await Food.findOneAndUpdate({ _id: params.id, user: user._id }, { $set: body }, { returnDocument: 'after', runValidators: true }).lean();
  if (!item) throw notFound('Custom food');
  return { item };
});

export const DELETE = route(async ({ user, params }) => {
  const res = await Food.deleteOne({ _id: params.id, user: user._id });
  if (!res.deletedCount) throw notFound('Custom food');
  return { ok: true };
});
