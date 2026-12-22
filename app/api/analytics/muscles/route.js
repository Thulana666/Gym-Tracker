import { route } from '@/lib/api';
import { addDays, startOfWeek } from '@/lib/dates';
import { muscleDays } from '@/lib/calc/muscles';
import { exerciseFactors } from '@/lib/services/muscles';
import WorkoutSession from '@/models/WorkoutSession';

const WEEKS = 26;

/** Who trained what over the last half year, compact enough for the page to slice by week itself. */
export const GET = route(async ({ user, today }) => {
  const from = addDays(startOfWeek(today), -7 * (WEEKS - 1));
  const [sessions, factors] = await Promise.all([
    WorkoutSession.find({ user: user._id, dateKey: { $gte: from, $lte: today } }).sort({ dateKey: 1 }).select('dateKey entries').lean(),
    exerciseFactors(user._id),
  ]);
  return { from, today, log: muscleDays(sessions, factors) };
});
