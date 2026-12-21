import { route, readJson, parse } from '@/lib/api';
import { copyDaySchema } from '@/lib/validators';
import { HttpError } from '@/lib/errors';
import NutritionLog from '@/models/NutritionLog';

// Copies every food and water entry from one day to another.
export const POST = route(async ({ req, user }) => {
  const { from, to } = parse(copyDaySchema, await readJson(req));
  if (from === to) throw new HttpError(400, 'Choose a different day.');
  const items = await NutritionLog.find({ user: user._id, dateKey: from }).lean();
  if (!items.length) throw new HttpError(400, 'Nothing was logged on that day.');
  await NutritionLog.insertMany(items.map(({ _id, clientId, createdAt, updatedAt, ...rest }) => ({ ...rest, dateKey: to })));
  return { ok: true, count: items.length };
});
