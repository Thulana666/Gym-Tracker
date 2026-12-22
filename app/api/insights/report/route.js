import { route } from '@/lib/api';
import { getReport } from '@/lib/services/insights';

export const GET = route(async ({ user, today }) => ({ report: await getReport(user._id, today) }));
