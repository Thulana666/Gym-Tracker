// Double-progression engine. Works on the top stage of each working set.
import { round, roundToStep } from '../units.js';
import { EQUIPMENT_INCREMENT } from '../constants.js';

const same = (a, b) => Math.abs(a - b) < 0.01;

export function incrementFor(exercise) {
  if (exercise?.increment > 0) return exercise.increment;
  return EQUIPMENT_INCREMENT[exercise?.equipment] || 2.5;
}

/**
 * @param history  [{ sessionId, dateKey, sets: [{ weightKg, reps }] }] oldest → newest
 * @param opts     { repMin, repMax, increment, targetSets, requiredSessions }
 */
export function analyzeProgression(history, opts) {
  const { repMin, repMax, increment = 2.5, targetSets, requiredSessions = 1 } = opts;
  const valid = (history || []).filter((h) => h.sets?.length);
  if (!valid.length) return { status: 'no-data', message: 'No history yet. Your first session sets the baseline.' };

  const last = valid[valid.length - 1];
  const workW = Math.max(...last.sets.map((s) => s.weightKg || 0));
  const atW = last.sets.filter((s) => same(s.weightKg || 0, workW));
  const need = Math.max(1, Math.min(targetSets || atW.length, atW.length || 1));

  const hitTop = (sess) => {
    const sAtW = sess.sets.filter((s) => same(s.weightKg || 0, workW));
    const required = Math.max(1, targetSets || sAtW.length);
    return sAtW.length >= Math.min(required, sess.sets.length) && sAtW.length > 0 && sAtW.every((s) => s.reps >= repMax);
  };

  let streak = 0;
  for (let i = valid.length - 1; i >= 0; i--) {
    if (hitTop(valid[i])) streak++;
    else break;
  }

  const base = {
    currentWeight: workW,
    lastSets: last.sets,
    lastDate: last.dateKey,
    basedOnSessionId: last.sessionId,
    repMin,
    repMax,
    sessions: valid.length,
  };
  const fmt = (w) => (w > 0 ? `${round(w, 2)} kg` : 'bodyweight');

  if (streak >= requiredSessions) {
    const suggested = round(roundToStep(workW + increment, increment > 0 ? increment / 2 : 0.5), 2);
    return {
      ...base,
      status: 'ready',
      suggestedWeight: suggested,
      message: `All working sets reached ${repMax}+ reps at ${fmt(workW)}${streak > 1 ? ` for ${streak} sessions` : ''}. Try ${fmt(suggested)} and build back up from ${repMin} reps.`,
    };
  }
  if (hitTop(last)) {
    return {
      ...base,
      status: 'confirming',
      message: `Top of the range reached at ${fmt(workW)}. Repeat it next session to confirm before adding weight.`,
    };
  }

  if (valid.length >= 3) {
    const l3 = valid.slice(-3);
    const sameWeight = l3.every((h) => same(Math.max(...h.sets.map((s) => s.weightKg || 0)), workW));
    const repsAt = (h) => h.sets.filter((s) => same(s.weightKg || 0, workW)).reduce((a, s) => a + s.reps, 0);
    if (sameWeight && repsAt(l3[2]) <= repsAt(l3[0])) {
      return {
        ...base,
        status: 'stalled',
        message: `Reps at ${fmt(workW)} have not increased over the last 3 sessions. Check sleep, food and effort, or vary the rep target.`,
      };
    }
  }

  if (atW.every((s) => s.reps < repMin)) {
    return {
      ...base,
      status: 'below-range',
      message: `Every set at ${fmt(workW)} finished below ${repMin} reps. Keep the weight and build reps, or reduce slightly if technique slipped.`,
    };
  }

  const targets = atW.slice(0, need).map((s) => Math.min(repMax, s.reps + 1));
  return {
    ...base,
    status: 'building',
    targets,
    message: `Keep ${fmt(workW)} and add reps: aim for ${targets.join(' / ')} (range ${repMin}–${repMax}).`,
  };
}

export const PROGRESSION_LABEL = {
  'no-data': 'Baseline needed',
  ready: 'Ready to increase',
  confirming: 'Confirm next session',
  building: 'Building reps',
  stalled: 'Stalled',
  'below-range': 'Below range',
};
