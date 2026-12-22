import { route } from '@/lib/api';
import { coachInsights } from '@/lib/coach/insights';
import { coachRules } from '@/lib/coach/provider';

/** Smart Insights cards and suggested questions. Works without an AI key: it is all calculation. */
export const GET = route(async ({ req, user, today }) => coachInsights(user._id, today, coachRules(req)));
