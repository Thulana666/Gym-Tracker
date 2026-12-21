// Nutrition maths. Targets are starting estimates, never aggressive surpluses.
import { round } from '../units.js';

export const GOAL_SURPLUS = { lean_bulk: 250, recomp: 0, cut: -400, maintain: 0, strength: 150 };

export function bmr({ weightKg, heightCm, age, sex }) {
  if (!weightKg || !heightCm || !age) return null;
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  if (sex === 'male') return base + 5;
  if (sex === 'female') return base - 161;
  return base - 78; // midpoint when sex is not specified
}

export function suggestTargets({ weightKg, heightCm, age, sex, goal = 'lean_bulk', activityFactor = 1.55, surplusKcal }) {
  const b = bmr({ weightKg, heightCm, age, sex });
  if (!b) return null;
  const tdee = b * activityFactor;
  const surplus = surplusKcal ?? GOAL_SURPLUS[goal] ?? 0;
  const calories = Math.round((tdee + surplus) / 10) * 10;
  const proteinG = Math.round(weightKg * 1.8);
  const fatG = Math.round((calories * 0.25) / 9);
  const carbsG = Math.max(0, Math.round((calories - proteinG * 4 - fatG * 9) / 4));
  const waterMl = Math.round((weightKg * 35) / 100) * 100;
  return { bmr: Math.round(b), tdee: Math.round(tdee), calories, proteinG, fatG, carbsG, fibreG: 30, waterMl, surplus };
}

export function macrosFor(per100, grams) {
  const g = Number(grams) || 0;
  const k = g / 100;
  return {
    kcal: round((per100?.kcal || 0) * k, 0),
    protein: round((per100?.protein || 0) * k, 1),
    carbs: round((per100?.carbs || 0) * k, 1),
    fat: round((per100?.fat || 0) * k, 1),
    fibre: round((per100?.fibre || 0) * k, 1),
  };
}

export function totals(logs) {
  const t = { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0, waterMl: 0 };
  for (const l of logs || []) {
    if (l.kind === 'water') {
      t.waterMl += l.waterMl || 0;
      continue;
    }
    t.kcal += l.kcal || 0;
    t.protein += l.protein || 0;
    t.carbs += l.carbs || 0;
    t.fat += l.fat || 0;
    t.fibre += l.fibre || 0;
  }
  for (const k of Object.keys(t)) t[k] = round(t[k], k === 'kcal' || k === 'waterMl' ? 0 : 1);
  return t;
}
