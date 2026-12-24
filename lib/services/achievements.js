import mongoose from 'mongoose';
import { ACHIEVEMENTS } from '@/data/achievements';
import { getActiveProgram } from '@/lib/seed';
import { loadProfile } from '@/lib/services/account';
import { overridesMap } from '@/lib/services/program';
import { plannedTemplateId } from '@/lib/schedule';
import { rangeKeys, startOfWeek, addDays, startOfMonth, daysInMonth } from '@/lib/dates';
import { totals as nutritionTotals } from '@/lib/calc/nutrition';
import WorkoutSession from '@/models/WorkoutSession';
import PersonalRecord from '@/models/PersonalRecord';
import BodyMeasurement from '@/models/BodyMeasurement';
import ProgressPhoto from '@/models/ProgressPhoto';
import CardioSession from '@/models/CardioSession';
import NutritionLog from '@/models/NutritionLog';
import RecoveryLog from '@/models/RecoveryLog';
import Achievement from '@/models/Achievement';
import Notification from '@/models/Notification';

function weekStreaks(sessionDates, today) {
  const perWeek = new Map();
  for (const d of sessionDates) {
    const w = startOfWeek(d);
    perWeek.set(w, (perWeek.get(w) || 0) + 1);
  }
  if (!perWeek.size) return { best: 0, current: 0 };
  const weeks = [...perWeek.keys()].sort();
  let best = 0;
  let run = 0;
  for (let w = weeks[0]; w <= startOfWeek(today); w = addDays(w, 7)) {
    if ((perWeek.get(w) || 0) >= 3) run += 1;
    else run = 0;
    best = Math.max(best, run);
  }
  // Current streak: the in-progress week only counts once it reaches 3.
  let current = 0;
  let w = startOfWeek(today);
  if ((perWeek.get(w) || 0) < 3) w = addDays(w, -7);
  while ((perWeek.get(w) || 0) >= 3) {
    current += 1;
    w = addDays(w, -7);
  }
  return { best, current };
}

function bestWindow(days, planned, done, size) {
  if (days.length < size) return false;
  for (let i = 0; i + size <= days.length; i++) {
    let p = 0;
    let c = 0;
    for (let j = i; j < i + size; j++) {
      p += planned[j];
      c += done[j];
    }
    if (p > 0 && c / p >= 0.8) return true;
  }
  return false;
}

export async function computeStats(userId, today) {
  const uid = new mongoose.Types.ObjectId(String(userId));
  const [program, profile, sessions, prs, measurements, photos, cardio, nutritionDays, recoveryLogs] = await Promise.all([
    getActiveProgram(userId),
    loadProfile(userId, today),
    WorkoutSession.find({ user: userId }).select('dateKey totals').lean(),
    PersonalRecord.countDocuments({ user: userId }),
    BodyMeasurement.find({ user: userId }).select('dateKey weightKg').sort({ dateKey: 1 }).lean(),
    ProgressPhoto.countDocuments({ user: userId }),
    CardioSession.find({ user: userId }).select('dateKey sessionId').lean(),
    NutritionLog.aggregate([{ $match: { user: uid, kind: 'food' } }, { $group: { _id: '$dateKey' } }, { $count: 'n' }]),
    RecoveryLog.countDocuments({ user: userId, source: { $ne: 'device' } }), // check-ins, not days a watch filled in
  ]);
  const start = profile.scheduleModeHistory?.[0]?.from || today;
  const days = start <= today ? rangeKeys(start, today) : [today];
  const overrides = await overridesMap(userId, days[0], today);
  const doneByDay = new Map();
  for (const s of sessions) doneByDay.set(s.dateKey, (doneByDay.get(s.dateKey) || 0) + 1);
  const planned = days.map((d) => (plannedTemplateId(d, program, profile, overrides) ? 1 : 0));
  const done = days.map((d) => Math.min(1, doneByDay.get(d) || 0));

  const weights = measurements.filter((m) => m.weightKg);
  const startW = profile.startWeightKg ?? weights[0]?.weightKg;
  const latestW = weights[weights.length - 1]?.weightKg;
  let weightProgress = 0;
  if (startW && latestW && profile.targetWeightKg && profile.targetWeightKg !== startW) {
    weightProgress = (latestW - startW) / (profile.targetWeightKg - startW);
  }
  const streaks = weekStreaks(sessions.map((s) => s.dateKey), today);
  return {
    profile,
    program,
    overrides,
    sessions,
    workouts: sessions.length,
    trainingSessions: sessions.length + cardio.filter((c) => !c.sessionId).length,
    prs,
    consistency30: bestWindow(days, planned, done, 30) ? 1 : 0,
    consistency100: bestWindow(days, planned, done, 100) ? 1 : 0,
    bestWeekStreak: streaks.best,
    currentWeekStreak: streaks.current,
    weightProgress: Math.max(0, weightProgress),
    totalVolume: sessions.reduce((a, s) => a + (s.totals?.volumeKg || 0), 0),
    measurements: measurements.length,
    weighIns: weights,
    photos,
    cardio: cardio.length,
    cardioList: cardio,
    nutritionDays: nutritionDays[0]?.n || 0,
    recoveryLogs,
  };
}

/** Evaluates every achievement, stores new unlocks and returns the full list. */
export async function evaluateAchievements(userId, today) {
  const stats = await computeStats(userId, today);
  const stored = await Achievement.find({ user: userId }).lean();
  const have = new Map(stored.map((a) => [a.key, a]));
  const fresh = [];
  const list = ACHIEVEMENTS.map(({ test, ...a }) => {
    const r = test(stats);
    const rec = have.get(a.key);
    if (r.done && !rec) fresh.push(a.key);
    return { ...a, ...r, unlockedAt: rec?.unlockedAt || null, seen: rec?.seen ?? false };
  });
  if (fresh.length) {
    const now = new Date();
    await Achievement.insertMany(fresh.map((key) => ({ user: userId, key, unlockedAt: now, seen: false })), { ordered: false }).catch(() => {});
    await Notification.insertMany(
      fresh.map((key) => {
        const a = ACHIEVEMENTS.find((x) => x.key === key);
        return { user: userId, kind: 'achievement', title: `Achievement unlocked: ${a.title}`, body: a.detail, link: '/achievements' };
      })
    );
    for (const item of list) if (fresh.includes(item.key)) item.unlockedAt = now;
  }
  return { list, fresh, stats };
}

/** Current-month challenges, all measured from stored data. */
export async function monthlyChallenges(userId, today, stats) {
  const from = startOfMonth(today);
  const to = addDays(from, daysInMonth(today) - 1);
  // A month you joined part-way through only counts the planned days since you started.
  const start = stats.profile.scheduleModeHistory?.[0]?.from;
  const countFrom = start && start > from ? start : from;
  const monthOverrides = await overridesMap(userId, countFrom, to);
  const plannedDays = rangeKeys(countFrom, to).filter((d) => plannedTemplateId(d, stats.program, stats.profile, monthOverrides)).length;
  const workouts = stats.sessions.filter((s) => s.dateKey >= from && s.dateKey <= to).length;
  const weighIns = stats.weighIns.filter((m) => m.dateKey >= from && m.dateKey <= to).length;
  const cardio = stats.cardioList.filter((c) => c.dateKey >= from && c.dateKey <= to).length;
  const out = [
    { key: 'workouts', title: `Complete ${plannedDays || 12} planned workouts this month`, progress: workouts, target: plannedDays || 12 },
    { key: 'weighins', title: 'Log bodyweight 12 times', progress: weighIns, target: 12 },
    { key: 'cardio', title: 'Complete 10 cardio sessions', progress: cardio, target: 10 },
  ];
  const proteinTarget = stats.profile.nutrition?.proteinG;
  if (proteinTarget) {
    const logs = await NutritionLog.find({ user: userId, dateKey: { $gte: from, $lte: to }, kind: 'food' }).select('dateKey protein kind').lean();
    const byDay = new Map();
    for (const l of logs) {
      if (!byDay.has(l.dateKey)) byDay.set(l.dateKey, []);
      byDay.get(l.dateKey).push(l);
    }
    const hit = [...byDay.values()].filter((ls) => nutritionTotals(ls).protein >= proteinTarget).length;
    out.push({ key: 'protein', title: `Hit ${proteinTarget} g protein on 20 days`, progress: hit, target: 20 });
  }
  return out.map((c) => ({ ...c, done: c.progress >= c.target }));
}
