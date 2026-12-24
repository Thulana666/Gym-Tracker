// Readiness estimate and plain-language observations. Not medical advice.
import { addDays } from '../dates.js';
import { round } from '../units.js';

function sleepScore(h) {
  if (h == null) return null;
  if (h >= 7 && h <= 9) return 1;
  if (h > 9) return 0.9;
  if (h >= 6) return 0.75;
  if (h >= 5) return 0.5;
  return 0.25;
}
const pos = (v) => (v == null ? null : (v - 1) / 4);
const neg = (v) => (v == null ? null : (5 - v) / 4);

/** A day the athlete checked in on, as opposed to one that only holds numbers from their phone or watch. */
export const isCheckIn = (log) => log.source !== 'device';

export function readiness(log) {
  if (!log || !isCheckIn(log)) return null; // hours of sleep alone say too little about how ready someone is
  const parts = [
    [sleepScore(log.sleepHours), 0.3],
    [pos(log.sleepQuality), 0.15],
    [neg(log.soreness), 0.2],
    [neg(log.fatigue), 0.15],
    [pos(log.energy), 0.1],
    [neg(log.stress), 0.1],
  ].filter(([v]) => v != null);
  if (!parts.length) return null;
  const w = parts.reduce((a, [, wt]) => a + wt, 0);
  const score = Math.round((parts.reduce((a, [v, wt]) => a + v * wt, 0) / w) * 100);
  let label = 'Prioritise recovery';
  if (score >= 80) label = 'Ready to push';
  else if (score >= 60) label = 'Train as planned';
  else if (score >= 40) label = 'Consider a lighter session';
  return { score, label };
}

const avg = (arr) => (arr.length ? arr.reduce((a, v) => a + v, 0) / arr.length : null);

/**
 * @param logs      recovery logs (any order)
 * @param sessions  workout sessions from the last 14 days
 */
export function recoveryObservations({ logs = [], sessions = [], today }) {
  const out = [];
  const byDate = [...logs].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const checkIns = byDate.filter(isCheckIn);
  const latest = checkIns[checkIns.length - 1];
  const weekAgo = addDays(today, -6);
  const twoWeeksAgo = addDays(today, -13);

  const thisWeek = byDate.filter((l) => l.dateKey >= weekAgo && l.sleepHours != null).map((l) => l.sleepHours);
  const lastWeek = byDate.filter((l) => l.dateKey >= twoWeeksAgo && l.dateKey < weekAgo && l.sleepHours != null).map((l) => l.sleepHours);
  const a1 = avg(thisWeek);
  const a0 = avg(lastWeek);
  if (a1 != null && a0 != null && a0 - a1 >= 0.5) {
    out.push({ tone: 'attention', text: `Your average sleep dropped from ${round(a0, 1)} h to ${round(a1, 1)} h compared with the previous week.` });
  } else if (a1 != null && a1 < 7 && thisWeek.length >= 3) {
    out.push({ tone: 'attention', text: `You averaged ${round(a1, 1)} h of sleep over the last ${thisWeek.length} logged nights.` });
  } else if (a1 != null && a1 >= 7 && thisWeek.length >= 3) {
    out.push({ tone: 'positive', text: `Sleep has averaged ${round(a1, 1)} h over the last ${thisWeek.length} logged nights.` });
  }

  const recentSessions = sessions.filter((s) => s.dateKey >= weekAgo);
  const legSessions = recentSessions.filter((s) =>
    (s.entries || []).some((e) => !e.skipped && (e.exercises || []).some((x) => ['quads', 'hamstrings', 'glutes'].includes(x.primary)))
  ).length;
  if (latest && latest.dateKey >= addDays(today, -1) && latest.soreness >= 4 && legSessions >= 2) {
    out.push({ tone: 'attention', text: `You trained legs ${legSessions} times this week and reported high soreness. Consider reducing today's intensity.` });
  }

  const fatigued = checkIns.slice(-3);
  if (fatigued.length === 3 && fatigued.every((l) => l.fatigue >= 4)) {
    out.push({ tone: 'attention', text: 'Fatigue has been rated 4 or higher for your last three check-ins. A lighter day or an extra rest day may help.' });
  }
  const stressed = checkIns.slice(-3);
  if (stressed.length === 3 && stressed.every((l) => l.stress >= 4)) {
    out.push({ tone: 'neutral', text: 'Stress has been high on your last three check-ins. Training can still go ahead; keep an eye on sleep.' });
  }
  if (recentSessions.length >= 6) {
    out.push({ tone: 'neutral', text: `${recentSessions.length} sessions in the last 7 days. Make sure at least one full rest day is planned.` });
  }
  return out;
}
