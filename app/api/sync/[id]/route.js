import { route, isObjectId, notFound } from '@/lib/api';
import { unlinkPhone } from '@/lib/services/sync';

export const DELETE = route(async ({ user, params }) => {
  if (!isObjectId(params.id)) throw notFound('Phone');
  return unlinkPhone({ _id: params.id, user: user._id });
});
