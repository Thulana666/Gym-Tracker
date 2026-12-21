import { route } from '@/lib/api';
import { addDays, rangeKeys } from '@/lib/dates';
import { totals } from '@/lib/calc/nutrition';
import { loadProfile } from '@/lib/services/account';
import NutritionLog from '@/models/NutritionLog';

// Daily totals for the last N days (meal consistency and trends).
export const GET = route(async ({ user, url, today }) => {
  const days = Math.min(120, Number(url.searchParams.get('days')) || 30);
  const profile = await loadProfile(user._id, today);
  // Days before the account existed are not "unlogged" days.
  const start = profile.scheduleModeHistory?.[0]?.from;
  const earliest = addDays(today, -(days - 1));
  const from = start && start > earliest ? start : earliest;
  const logs = await NutritionLog.find({ user: user._id, dateKey: { $gte: from, $lte: today } }).lean();
  const byDay = new Map();
  for (const l of logs) {
    if (!byDay.has(l.dateKey)) byDay.set(l.dateKey, []);
    byDay.get(l.dateKey).push(l);
  }
  const t = profile.nutrition || {};
  const series = rangeKeys(from, today).map((d) => {
    const ls = byDay.get(d) || [];
    const tot = totals(ls);
    const foods = ls.filter((l) => l.kind === 'food');
    return { dateKey: d, logged: foods.length > 0, meals: new Set(foods.map((l) => l.meal)).size, ...tot };
  });
  const logged = series.filter((s) => s.logged);
  const avg = (k) => (logged.length ? Math.round(logged.reduce((a, s) => a + s[k], 0) / logged.length) : null);
  return {
    series,
    daysLogged: logged.length,
    avgKcal: avg('kcal'),
    avgProtein: avg('protein'),
    proteinHitDays: t.proteinG ? logged.filter((s) => s.protein >= t.proteinG).length : null,
    calorieOnTargetDays: t.calories ? logged.filter((s) => Math.abs(s.kcal - t.calories) <= t.calories * 0.1).length : null,
    targets: t,
  };
});
