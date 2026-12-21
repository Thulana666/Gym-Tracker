import { route } from '@/lib/api';
import { programOverload } from '@/lib/services/overload';

export const GET = route(async ({ user, today }) => {
  const { groups } = await programOverload(user._id, today);
  const counts = {};
  for (const g of groups) for (const i of g.items) counts[i.analysis.status] = (counts[i.analysis.status] || 0) + 1;
  return { groups, counts };
});
