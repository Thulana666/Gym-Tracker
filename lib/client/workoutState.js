// Pure helpers for the live workout. The in-progress state keeps typed values as strings
// in the athlete's display unit; they are converted to kg only when the session is saved.
import { displayToKg, kgToDisplay, round } from '../units.js';
import { sessionTotals } from '../calc/sets.js';
import { analyzeProgression, incrementFor } from '../calc/overload.js';
import { todayKey } from '../dates.js';
import { newClientId } from './ids.js';

export const uid = () => Math.random().toString(36).slice(2, 10);

export function snap(ex) {
  return {
    exerciseId: String(ex._id),
    name: ex.name,
    primary: ex.primary,
    secondary: ex.secondary || [],
    equipment: ex.equipment,
    loadType: ex.loadType || 'weighted',
  };
}

const emptyStage = () => ({ weight: '', reps: '' });
export const newPart = (stages = 1) => ({ stages: Array.from({ length: stages }, emptyStage), rir: '', rpe: '' });

export function newSet(partCount, { warmup = false, drops = 0 } = {}) {
  return {
    uid: uid(),
    isWarmup: warmup,
    completed: false,
    completedAt: null,
    notes: '',
    parts: Array.from({ length: partCount }, () => newPart(1 + drops)),
  };
}

/** Builds the sets for a block, pre-adding drop stages for dropset techniques. */
export function initialSets(count, partCount, technique) {
  return Array.from({ length: count }, (_, i) => {
    const drops = technique === 'dropset_all' || (technique === 'dropset_last' && i === count - 1) ? 1 : 0;
    return newSet(partCount, { drops });
  });
}

export function defaultRest(exercise, kind, restDefaults = {}) {
  if (kind === 'superset') return restDefaults.superset ?? 90;
  return exercise?.category === 'compound' ? restDefaults.compound ?? 120 : restDefaults.isolation ?? 75;
}

export function defaultReps(exercise, repRanges = {}) {
  if (exercise?.primary === 'calves') return repRanges.calves || { min: 15, max: 25 };
  if (exercise?.category === 'compound') return repRanges.compound || { min: 8, max: 12 };
  return repRanges.isolation || { min: 10, max: 15 };
}

export function makeEntry(exercises, { section = '', sets = 3, repMin, repMax, restSec, technique = 'none', notes = '', blockId, options, settings = {} } = {}) {
  const kind = exercises.length > 1 ? 'superset' : 'straight';
  const reps = defaultReps(exercises[0], settings.repRanges);
  return {
    uid: uid(),
    blockId: blockId || null,
    section,
    kind,
    skipped: false,
    notes,
    targetSets: sets,
    repMin: repMin ?? reps.min,
    repMax: repMax ?? reps.max,
    restSec: restSec ?? defaultRest(exercises[0], kind, settings.restDefaults),
    technique,
    options: options || exercises.map((e) => [String(e._id)]),
    exercises: exercises.map(snap),
    sets: initialSets(sets, exercises.length, technique),
    suggestion: null,
  };
}

/** Turns the /api/workouts/prefill response into a fresh in-progress workout. */
export function buildWorkout(res, { templateId = null, empty = false } = {}) {
  const settings = res.settings || {};
  const t = res.template;
  const entries = [];
  if (t && !empty) {
    for (const b of t.blocks || []) {
      const chosen = (b.slots || []).map((s) => s.options[s.selected] || s.options[0]).filter(Boolean);
      if (!chosen.length) continue;
      entries.push(
        makeEntry(chosen, {
          section: b.section,
          sets: b.sets,
          repMin: b.repMin,
          repMax: b.repMax,
          restSec: b.restSec,
          technique: b.technique,
          notes: b.notes,
          blockId: b._id ? String(b._id) : null,
          options: (b.slots || []).map((s) => s.options.map((o) => String(o._id))),
          settings,
        })
      );
    }
  }
  const units = settings.units || 'kg';
  const state = {
    v: 1,
    clientId: newClientId(),
    templateId: t?._id ? String(t._id) : templateId,
    templateName: t?.name || 'Freestyle workout',
    scheduleMode: res.scheduleMode,
    dateKey: todayKey(),
    startedAt: Date.now(),
    pausedAt: null,
    pausedMs: 0,
    units,
    bodyweight: res.bodyweight?.weightKg != null ? String(round(kgToDisplay(res.bodyweight.weightKg, units), 1)) : '',
    notes: '',
    entries,
    cardio: t?.cardio?.required
      ? { planned: true, include: true, type: t.cardio.defaultType || 'incline_walk', minutes: String(t.cardio.minMinutes || 10), target: `${t.cardio.minMinutes}–${t.cardio.maxMinutes}`, distanceKm: '', speedKmh: '', inclinePct: '', avgHr: '', calories: '', intensity: 'moderate' }
      : { planned: false, include: false, type: 'incline_walk', minutes: '', distanceKm: '', speedKmh: '', inclinePct: '', avgHr: '', calories: '', intensity: 'moderate' },
    rest: null,
    prs: [],
    focus: 0,
    settings: {
      restDefaults: settings.restDefaults,
      repRanges: settings.repRanges,
      prefs: settings.prefs || {},
      targetRir: settings.targetRir,
      trackRpe: !!settings.trackRpe,
    },
  };
  return applySuggestions(state, res.prefill || {}, res.exercises || {});
}

/** Adds a double-progression suggestion to each single-exercise entry. */
export function applySuggestions(state, prefill, exercises) {
  const required = state.settings?.prefs?.progressionSessions || 1;
  return {
    ...state,
    entries: state.entries.map((e) => (e.suggestion !== null && e.suggestion !== undefined ? e : { ...e, suggestion: suggestionFor(e, prefill, exercises, required, state.units) })),
  };
}

export function suggestionFor(entry, prefill, exercises, required = 1, units = 'kg') {
  if (entry.exercises.length !== 1) return false;
  const ex = entry.exercises[0];
  if (ex.loadType !== 'weighted') return false;
  const p = prefill[ex.exerciseId];
  if (!p?.history?.length) return false;
  const a = analyzeProgression(p.history, {
    repMin: entry.repMin,
    repMax: entry.repMax,
    increment: incrementFor(exercises[ex.exerciseId]),
    targetSets: entry.targetSets,
    requiredSessions: required,
  });
  if (a.status !== 'ready' || !a.suggestedWeight) return false;
  const decision = p.decisions?.find((d) => d.basedOnSessionId === a.basedOnSessionId);
  if (decision?.status === 'rejected') return false;
  return {
    status: decision?.status === 'accepted' ? 'accepted' : 'pending',
    fromWeightKg: a.currentWeight,
    toWeightKg: a.suggestedWeight,
    basedOnSessionId: a.basedOnSessionId,
    message: a.message,
    display: round(kgToDisplay(a.suggestedWeight, units), 2),
  };
}

/** Previous working sets for an exercise, used as placeholders ("last time"). */
export function previousSets(prefill, exerciseId) {
  return (prefill?.[exerciseId]?.last?.sets || []).filter((s) => !s.isWarmup);
}

export function elapsedSec(state, now = Date.now()) {
  if (!state?.startedAt) return 0;
  const end = state.pausedAt || now;
  return Math.max(0, Math.floor((end - state.startedAt - (state.pausedMs || 0)) / 1000));
}

const toNum = (v) => (v === '' || v == null ? null : Number(v));

/** Converts the in-progress state into the API payload. Incomplete sets are dropped. */
export function toPayload(state) {
  const units = state.units || 'kg';
  const kg = (v) => round(displayToKg(Number(v) || 0, units) || 0, 2);
  const endedAt = state.pausedAt || Date.now();
  const entries = state.entries.map((e, order) => {
    const sets = e.skipped
      ? []
      : e.sets
          .filter((s) => s.completed)
          .map((s, i) => ({
            setNumber: i + 1,
            isWarmup: s.isWarmup,
            completed: true,
            completedAt: s.completedAt ? new Date(s.completedAt).toISOString() : null,
            notes: s.notes || '',
            parts: s.parts.map((p) => ({
              stages: p.stages.filter((st) => toNum(st.reps) > 0).map((st) => ({ weightKg: kg(st.weight), reps: Math.round(Number(st.reps)) })),
              ...(toNum(p.rir) != null ? { rir: toNum(p.rir) } : {}),
              ...(toNum(p.rpe) != null ? { rpe: toNum(p.rpe) } : {}),
            })),
          }));
    return {
      blockId: e.blockId || undefined,
      section: e.section || '',
      kind: e.kind,
      order,
      skipped: e.skipped || sets.length === 0,
      notes: e.notes || '',
      targetSets: e.targetSets,
      repMin: e.repMin,
      repMax: e.repMax,
      restSec: e.restSec,
      technique: e.technique || 'none',
      exercises: e.exercises,
      sets,
    };
  });
  const c = state.cardio;
  const cardio =
    c?.include && Number(c.minutes) > 0
      ? {
          type: c.type,
          minutes: Number(c.minutes),
          intensity: c.intensity || 'moderate',
          ...Object.fromEntries(['distanceKm', 'speedKmh', 'inclinePct', 'avgHr', 'calories'].filter((k) => toNum(c[k]) != null).map((k) => [k, toNum(c[k])])),
        }
      : null;
  return {
    clientId: state.clientId,
    templateId: state.templateId || null,
    templateName: state.templateName,
    scheduleMode: state.scheduleMode,
    dateKey: state.dateKey,
    startedAt: new Date(state.startedAt).toISOString(),
    endedAt: new Date(endedAt).toISOString(),
    durationSec: elapsedSec(state, endedAt),
    pausedSec: Math.round((state.pausedMs || 0) / 1000),
    bodyweightKg: state.bodyweight ? kg(state.bodyweight) : undefined,
    notes: state.notes || '',
    entries,
    cardio,
  };
}

/** Counts for the finish dialog. */
export function progressCounts(state) {
  let done = 0;
  let open = 0;
  let filledOpen = 0;
  for (const e of state.entries) {
    if (e.skipped) continue;
    for (const s of e.sets) {
      if (s.isWarmup) continue;
      if (s.completed) done += 1;
      else {
        open += 1;
        if (s.parts.some((p) => p.stages.some((st) => st.reps !== '' || st.weight !== ''))) filledOpen += 1;
      }
    }
  }
  return { done, open, filledOpen };
}

/** Totals computed locally from the payload (used when the save is queued offline). */
export function localTotals(payload) {
  return sessionTotals(payload);
}
