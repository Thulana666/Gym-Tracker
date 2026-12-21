// Insights engine. Every item says whether it is a measurement, an estimate or a recommendation.
import { exerciseSessionStats, workingParts } from './sets.js';
import { muscleVolume } from './analytics.js';
import { analyzeProgression } from './overload.js';
import { addDays } from '../dates.js';
import { round } from '../units.js';
import { MUSCLE_LABEL } from '../constants.js';

const fmtSet = (s) => `${round(s.weightKg, 1)} kg × ${s.reps}`;
const e1 = (s) => (s.weightKg > 0 && s.reps <= 15 ? s.weightKg * (1 + s.reps / 30) : null);

function bestSet(sets) {
  return sets.reduce((best, s) => {
    if (!best) return s;
    if (s.weightKg > best.weightKg || (s.weightKg === best.weightKg && s.reps > best.reps)) return s;
    return best;
  }, null);
}

export function buildInsights({ sessions, weights = [], profile, today, plan, progressionTargets = {} }) {
  const out = [];
  const sorted = [...sessions].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const recentFrom = addDays(today, -55);

  // Per-exercise trends over the last 8 weeks
  const byEx = new Map();
  for (const s of sorted) {
    if (s.dateKey < recentFrom) continue;
    for (const p of workingParts(s)) {
      if (!byEx.has(p.exerciseId)) byEx.set(p.exerciseId, { name: p.exercise.name, loadType: p.exercise.loadType, sessions: [] });
    }
  }
  const improving = [];
  const declining = [];
  for (const [id, info] of byEx) {
    const hist = sorted
      .filter((s) => s.dateKey >= recentFrom)
      .map((s) => ({ s, st: exerciseSessionStats(s, id) }))
      .filter((x) => x.st);
    if (hist.length < 2) continue;
    const first = bestSet(hist[0].st.topSets);
    const last = bestSet(hist[hist.length - 1].st.topSets);
    const e0 = e1(first);
    const eN = e1(last);
    if (last.weightKg === first.weightKg && last.reps > first.reps) {
      improving.push({ score: (last.reps - first.reps) / first.reps, text: `${info.name} improved from ${fmtSet(first)} to ${fmtSet(last)}.` });
    } else if (last.weightKg > first.weightKg && (eN == null || e0 == null || eN >= e0)) {
      improving.push({ score: (last.weightKg - first.weightKg) / Math.max(1, first.weightKg), text: `${info.name} moved from ${fmtSet(first)} to ${fmtSet(last)}.` });
    }
    if (hist.length >= 3 && info.loadType === 'weighted') {
      const lastE = hist[hist.length - 1].st.bestE1rm;
      const prevE = (hist[hist.length - 2].st.bestE1rm + hist[hist.length - 3].st.bestE1rm) / 2;
      if (lastE && prevE && lastE < prevE * 0.93) {
        declining.push({ score: 1 - lastE / prevE, text: `${info.name}: your latest best set (${fmtSet(last)}) is below your previous two sessions.` });
      }
    }
    const target = progressionTargets[id];
    if (target) {
      const a = analyzeProgression(hist.map((x) => ({ sessionId: String(x.s._id), dateKey: x.s.dateKey, sets: x.st.topSets })), target);
      if (a.status === 'stalled') out.push({ kind: 'recommendation', tone: 'attention', title: `${info.name} has stalled`, text: a.message });
    }
  }
  improving.sort((a, b) => b.score - a.score).slice(0, 3).forEach((i) => out.unshift({ kind: 'measured', tone: 'positive', title: 'Improving', text: i.text }));
  declining.sort((a, b) => b.score - a.score).slice(0, 2).forEach((i) => out.push({ kind: 'measured', tone: 'attention', title: 'Lower than recent sessions', text: i.text }));

  // Muscle volume: last 4 weeks vs the 4 weeks before
  const cur = muscleVolume(sorted.filter((s) => s.dateKey > addDays(today, -28)));
  const prev = muscleVolume(sorted.filter((s) => s.dateKey <= addDays(today, -28) && s.dateKey > addDays(today, -56)));
  const changes = Object.keys(cur)
    .map((m) => ({ m, now: cur[m].direct / 4, before: prev[m].direct / 4 }))
    .filter((c) => c.before >= 2 && Math.abs(c.now - c.before) / c.before >= 0.2);
  for (const c of changes.slice(0, 3)) {
    const dir = c.now > c.before ? 'higher' : 'lower';
    out.push({
      kind: 'measured',
      tone: 'neutral',
      title: `${MUSCLE_LABEL[c.m]} volume ${dir}`,
      text: `Weekly direct ${MUSCLE_LABEL[c.m].toLowerCase()} sets are ${dir} than your previous 4-week block (${round(c.now, 1)} vs ${round(c.before, 1)} per week).`,
    });
  }
  const top = Object.entries(cur).sort((a, b) => b[1].direct - a[1].direct)[0];
  if (top && top[1].direct >= 12) {
    out.push({ kind: 'measured', tone: 'neutral', title: 'Highest volume', text: `${MUSCLE_LABEL[top[0]]} received the most direct work over the last 4 weeks (${round(top[1].direct / 4, 1)} sets per week).` });
  }

  // Leg session size
  const legSessions = sorted.filter((s) => s.dateKey > addDays(today, -28) && workingParts(s).some((p) => ['quads', 'hamstrings', 'glutes'].includes(p.exercise.primary)));
  if (legSessions.length >= 2) {
    const avgSets = legSessions.reduce((a, s) => a + workingParts(s).length, 0) / legSessions.length;
    if (avgSets >= 28) out.push({ kind: 'measured', tone: 'neutral', title: 'Long leg sessions', text: `Your leg sessions contain an average of ${Math.round(avgSets)} working sets.` });
  }

  // Consistency
  if (plan?.planned >= 3) {
    const pct = Math.round((Math.min(plan.completed, plan.planned) / plan.planned) * 100);
    const since = plan.accountStart && plan.accountStart > addDays(today, -27);
    out.push({
      kind: 'measured',
      tone: pct >= 80 ? 'positive' : 'neutral',
      title: since ? 'Since you started' : 'Last 4 weeks',
      text: `You completed ${plan.completed} of ${plan.planned} planned sessions (${pct}%).`,
    });
  }

  // Bodyweight trend
  const w = weights.filter((x) => x.dateKey > addDays(today, -28)).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  if (w.length >= 4) {
    const days = Math.max(7, (new Date(w[w.length - 1].dateKey) - new Date(w[0].dateKey)) / 86400000);
    const perWeek = ((w[w.length - 1].weightKg - w[0].weightKg) / days) * 7;
    out.push({
      kind: 'measured',
      tone: 'neutral',
      title: 'Bodyweight trend',
      text: `Bodyweight changed ${perWeek >= 0 ? '+' : ''}${round(perWeek, 2)} kg per week over your last ${w.length} weigh-ins.`,
    });
    const target = profile?.targetWeightKg;
    const latest = w[w.length - 1].weightKg;
    if (target && Math.abs(perWeek) > 0.02 && Math.sign(target - latest) === Math.sign(perWeek)) {
      const weeks = Math.round(Math.abs((target - latest) / perWeek));
      out.push({ kind: 'estimate', tone: 'neutral', title: 'Target projection', text: `At this rate you would reach ${target} kg in about ${weeks} weeks. Projections assume the trend stays the same.` });
    }
  }
  return out;
}
