import { route } from '@/lib/api';
import { coachInsights } from '@/lib/coach/insights';

/** Smart Insights cards and suggested questions. Works without an AI key: it is all calculation. */
export const GET = route(async ({ user, today }) => coachInsights(user._id, today));
