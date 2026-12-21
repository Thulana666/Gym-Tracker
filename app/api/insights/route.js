import { route } from '@/lib/api';
import { getInsights } from '@/lib/services/insights';

export const GET = route(async ({ user, today }) => ({ insights: await getInsights(user._id, today) }));
