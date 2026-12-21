import { route } from '@/lib/api';
import { evaluateAchievements, monthlyChallenges } from '@/lib/services/achievements';
import PersonalRecord from '@/models/PersonalRecord';

export const GET = route(async ({ user, today }) => {
  const { list, stats } = await evaluateAchievements(user._id, today);
  const [challenges, prs] = await Promise.all([
    monthlyChallenges(user._id, today, stats),
    PersonalRecord.find({ user: user._id }).sort({ dateKey: -1, createdAt: -1 }).limit(40).lean(),
  ]);
  return {
    achievements: list,
    unseen: list.filter((a) => a.unlockedAt && !a.seen).map((a) => a.key),
    streaks: { current: stats.currentWeekStreak, best: stats.bestWeekStreak },
    totals: { workouts: stats.workouts, prs: stats.prs, cardio: stats.cardio, volume: stats.totalVolume },
    challenges,
    prs,
  };
});
