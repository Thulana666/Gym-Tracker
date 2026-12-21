import { route, readJson, parse } from '@/lib/api';
import { nutritionLogSchema, dateKey as dk } from '@/lib/validators';
import { createIdempotent } from '@/lib/crud';
import { totals, suggestTargets } from '@/lib/calc/nutrition';
import { loadProfile } from '@/lib/services/account';
import { latestBodyweight } from '@/lib/services/prefill';
import NutritionLog from '@/models/NutritionLog';

export const GET = route(async ({ user, url, today }) => {
  const date = dk.parse(url.searchParams.get('date') || today);
  const [items, profile, bw] = await Promise.all([
    NutritionLog.find({ user: user._id, dateKey: date }).sort({ createdAt: 1 }).lean(),
    loadProfile(user._id, today),
    latestBodyweight(user._id),
  ]);
  const weightKg = bw?.weightKg || profile.startWeightKg;
  const suggestion = weightKg
    ? suggestTargets({
        weightKg,
        heightCm: profile.heightCm,
        age: profile.age,
        sex: profile.sex,
        goal: profile.goal,
        activityFactor: profile.nutrition?.activityFactor,
        surplusKcal: profile.nutrition?.surplusKcal,
      })
    : null;
  return { date, items, totals: totals(items), targets: profile.nutrition, suggestion, weightKg: weightKg || null };
});

export const POST = route(async ({ req, user }) => {
  const body = parse(nutritionLogSchema, await readJson(req));
  return { item: await createIdempotent(NutritionLog, user, body) };
});
