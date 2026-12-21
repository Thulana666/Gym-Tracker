// Achievement definitions. `test(stats)` returns { done, progress, target }.
const count = (key, target) => (s) => ({ done: (s[key] || 0) >= target, progress: Math.min(s[key] || 0, target), target });

export const ACHIEVEMENTS = [
  { key: 'first-workout', title: 'First Workout', detail: 'Complete your first logged workout.', tier: 'bronze', test: count('workouts', 1) },
  { key: 'workouts-10', title: '10 Workouts', detail: 'Complete 10 workouts.', tier: 'bronze', test: count('workouts', 10) },
  { key: 'workouts-50', title: '50 Workouts', detail: 'Complete 50 workouts.', tier: 'silver', test: count('workouts', 50) },
  { key: 'workouts-100', title: '100 Workouts', detail: 'Complete 100 workouts.', tier: 'gold', test: count('workouts', 100) },
  { key: 'workouts-250', title: '250 Workouts', detail: 'Complete 250 workouts.', tier: 'gold', test: count('workouts', 250) },
  { key: 'sessions-100', title: 'First 100 Training Sessions', detail: '100 sessions across lifting and stand-alone cardio.', tier: 'gold', test: count('trainingSessions', 100) },
  { key: 'first-pr', title: 'First Personal Record', detail: 'Beat a previous best with a valid comparison.', tier: 'bronze', test: count('prs', 1) },
  { key: 'prs-10', title: '10 Personal Records', detail: 'Set 10 valid personal records.', tier: 'silver', test: count('prs', 10) },
  { key: 'prs-50', title: '50 Personal Records', detail: 'Set 50 valid personal records.', tier: 'gold', test: count('prs', 50) },
  { key: 'consistency-30', title: '30-Day Consistency', detail: 'Complete at least 80% of planned sessions over any 30-day stretch.', tier: 'silver', test: count('consistency30', 1) },
  { key: 'consistency-100', title: '100-Day Consistency', detail: 'Complete at least 80% of planned sessions over any 100-day stretch.', tier: 'gold', test: count('consistency100', 1) },
  { key: 'streak-4', title: '4-Week Streak', detail: 'Four weeks in a row with 3+ workouts.', tier: 'bronze', test: count('bestWeekStreak', 4) },
  { key: 'streak-12', title: '12-Week Streak', detail: 'Twelve weeks in a row with 3+ workouts.', tier: 'gold', test: count('bestWeekStreak', 12) },
  { key: 'bodyweight-halfway', title: 'Halfway to Target', detail: 'Bodyweight is halfway from your start weight to your target.', tier: 'silver', test: (s) => ({ done: s.weightProgress >= 0.5, progress: Math.round(Math.min(1, s.weightProgress || 0) * 100), target: 100 }) },
  { key: 'bodyweight-target', title: 'Bodyweight Milestone', detail: 'Reach your target bodyweight.', tier: 'gold', test: (s) => ({ done: s.weightProgress >= 1, progress: Math.round(Math.min(1, s.weightProgress || 0) * 100), target: 100 }) },
  { key: 'volume-100k', title: '100 Tonnes Moved', detail: 'Lift a total of 100,000 kg across all working sets.', tier: 'silver', test: count('totalVolume', 100000) },
  { key: 'volume-1m', title: '1,000 Tonnes Moved', detail: 'Lift a total of 1,000,000 kg.', tier: 'gold', test: count('totalVolume', 1000000) },
  { key: 'first-measurement', title: 'Measured Up', detail: 'Log your first body measurements.', tier: 'bronze', test: count('measurements', 1) },
  { key: 'first-photo', title: 'Day One Photo', detail: 'Upload your first progress photo.', tier: 'bronze', test: count('photos', 1) },
  { key: 'cardio-10', title: 'Cardio Regular', detail: 'Log 10 cardio sessions.', tier: 'bronze', test: count('cardio', 10) },
  { key: 'cardio-50', title: 'Engine Builder', detail: 'Log 50 cardio sessions.', tier: 'silver', test: count('cardio', 50) },
  { key: 'nutrition-7', title: 'Fuel Tracker', detail: 'Log food on 7 different days.', tier: 'bronze', test: count('nutritionDays', 7) },
  { key: 'recovery-7', title: 'Recovery Aware', detail: 'Complete 7 recovery check-ins.', tier: 'bronze', test: count('recoveryLogs', 7) },
];

export const ACHIEVEMENT_BY_KEY = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.key, a]));
