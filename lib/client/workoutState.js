// Pure helpers for the live workout. The in-progress state keeps typed values as strings
// in the athlete's display unit; they are converted to kg only when the session is saved.
import { displayToKg, kgToDisplay, round } from '../units.js';
import { sessionTotals } from '../calc/sets.js';
import { analyzeProgression, incrementFor } from '../calc/overload.js';
import { checkSetPR, bumpBests } from '../calc/prs.js';
import { compareStats, statsOfSets } from '../calc/compare.js';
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
  const ready = applySuggestions(state, res.prefill || {}, res.exercises || {});
  ready.entries.forEach((e) => fillWeights(e, res.prefill, units));
  return ready;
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

/** True while a stage still holds the weight that was filled in for it (or nothing at all). */
const untouched = (stage) => stage.weight === (stage.auto ?? '');

/**
 * Puts the weight to expect into every open working set, so it only needs typing when it
 * changes: the accepted target, otherwise what was lifted in that set last time. `auto` keeps
 * what was filled in, which tells it apart from a weight the athlete typed.
 */
export function fillWeights(entry, prefill, units) {
  const target = entry.suggestion?.status === 'accepted' && entry.exercises.length === 1 ? String(entry.suggestion.display) : '';
  entry.sets
    .filter((s) => !s.isWarmup)
    .forEach((set, n) => {
      if (set.completed) return;
      set.parts.forEach((part, i) => {
        const prevSets = previousSets(prefill, entry.exercises[i].exerciseId);
        const prev = prevSets[n] || prevSets[prevSets.length - 1];
        part.stages.forEach((st, j) => {
          if (!untouched(st)) return;
          // A weight already filled in may have been updated since, so only a target replaces it.
          const kg = st.auto ? 0 : prev?.stages?.[j]?.weightKg;
          const weight = (j === 0 && target) || (kg > 0 ? String(round(kgToDisplay(kg, units), 2)) : '');
          if (weight) st.weight = st.auto = weight;
        });
      });
    });
}

/** Adds a working set that starts with the weight of the set before it. */
export function addWorkingSet(entry, prefill, units) {
  const before = entry.sets.filter((s) => !s.isWarmup).pop();
  const set = newSet(entry.exercises.length);
  set.parts.forEach((part, i) => {
    const weight = before?.parts[i]?.stages[0].weight;
    if (Number(weight) > 0) part.stages[0].weight = part.stages[0].auto = weight;
  });
  entry.sets.push(set);
  if (!before) fillWeights(entry, prefill, units);
}

/** A changed weight also goes to the later sets that were expecting the same one. */
export function carryWeight(entry, set) {
  if (set.isWarmup) return;
  const later = entry.sets.slice(entry.sets.indexOf(set) + 1).filter((s) => !s.isWarmup && !s.completed);
  set.parts.forEach((part, i) => {
    const st = part.stages[0];
    const from = st.auto ?? '';
    st.auto = st.weight;
    if (st.weight === from || (!from && !(Number(st.weight) > 0))) return;
    for (const s of later) {
      const next = s.parts[i].stages[0];
      if (untouched(next) && next.weight === from) next.weight = next.auto = st.weight;
    }
  });
}

/**
 * The numbers a set would be saved with: what was typed, otherwise the value shown as a
 * placeholder (last time or the accepted target). `missing` is set when that is not enough.
 */
export function resolveSet(state, entry, set, prefill) {
  const workIndex = entry.sets.filter((x) => !x.isWarmup).indexOf(set);
  let missing = null;
  const parts = set.parts.map((part, i) => {
    const ex = entry.exercises[i];
    let { weight, reps } = part.stages[0];
    const prevSets = previousSets(prefill, ex.exerciseId);
    const prev = set.isWarmup ? null : prevSets[workIndex] || prevSets[prevSets.length - 1];
    if (weight === '') {
      if (!set.isWarmup && entry.suggestion?.status === 'accepted' && entry.exercises.length === 1) weight = String(entry.suggestion.display);
      else if (prev?.stages?.[0]) weight = String(round(kgToDisplay(prev.stages[0].weightKg || 0, state.units), 2));
      else weight = ex.loadType === 'weighted' ? '' : '0';
    }
    if (reps === '' && prev?.stages?.[0]?.reps) reps = String(prev.stages[0].reps);
    if (!missing && !(Number(reps) > 0)) missing = `Enter the reps for ${ex.name}.`;
    if (!missing && ex.loadType === 'weighted' && weight === '') missing = `Enter the weight for ${ex.name}.`;
    return { weight, reps };
  });
  return { parts, missing };
}

/** Rest after a set, in seconds (0 when the automatic timer is off). */
export function restAfter(state, entry, set) {
  if (state.settings?.prefs?.autoRestTimer === false) return 0;
  return set.isWarmup ? Math.min(60, entry.restSec || 60) : entry.restSec || 90;
}
export const restLabel = (entry) => (entry.kind === 'superset' ? 'Rest after round' : 'Rest');

/**
 * Ticks off a set on a draft of the workout: fills empty fields, checks for records, starts
 * the rest and moves on when the exercise is finished. Returns { error } (nothing changed),
 * or { prs, scrollTo }. Used by the app and when replaying lock-screen presses.
 */
export function completeSetIn(s, { entryUid, setUid, prefill, now = Date.now() }) {
  const ei = s.entries.findIndex((x) => x.uid === entryUid);
  const e = s.entries[ei];
  const set = e?.sets.find((x) => x.uid === setUid);
  if (!set || set.completed) return {};
  const { parts, missing } = resolveSet(s, e, set, prefill);
  if (missing) return { error: missing };
  parts.forEach((p, i) => Object.assign(set.parts[i].stages[0], p));
  carryWeight(e, set);
  set.completed = true;
  set.completedAt = now;
  const result = {};

  // Live PR check against the bests known when the workout started (warm-ups never count).
  if (!set.isWarmup) {
    s.bests = s.bests || {};
    const hits = [];
    set.parts.forEach((p, i) => {
      const ex = e.exercises[i];
      const st = p.stages[0];
      const weightKg = displayToKg(Number(st.weight) || 0, s.units) || 0;
      const reps = Number(st.reps);
      const b = s.bests[ex.exerciseId];
      const prs = b ? checkSetPR(b, { weightKg, reps, loadType: ex.loadType }) : [];
      if (prs.length) {
        hits.push(...prs.map((pr) => ({ ...pr, exerciseId: ex.exerciseId, name: ex.name })));
        set.prTypes = prs.map((pr) => pr.type);
      }
      if (b) s.bests[ex.exerciseId] = bumpBests(b, { weightKg, reps, loadType: ex.loadType });
    });
    if (hits.length) {
      s.prs = [...(s.prs || []), ...hits.map((h) => ({ ...h, setUid }))];
      result.prs = hits;
    }
  }

  const dur = restAfter(s, e, set);
  if (dur > 0) s.rest = { endsAt: now + dur * 1000, duration: dur, label: restLabel(e) };

  // Move focus to the next unfinished exercise when this one is done.
  const working = e.sets.filter((x) => !x.isWarmup);
  if (working.length && working.every((x) => x.completed)) {
    const next = s.entries.findIndex((x, i) => i > ei && !x.skipped && x.sets.some((y) => !y.completed && !y.isWarmup));
    if (next !== -1) {
      s.focus = next;
      result.scrollTo = s.entries[next].uid;
    }
  }
  return result;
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
/**
 * Completed sets so far against the same sets last time, so set 1 is never compared with a
 * whole session. Null until a set that also has a previous one is completed.
 */
export function liveComparison(entry, partIndex, prefill, units) {
  const exercise = entry.exercises[partIndex];
  const prev = previousSets(prefill, exercise.exerciseId);
  const before = [];
  const now = [];
  entry.sets
    .filter((s) => !s.isWarmup)
    .forEach((s, i) => {
      if (!s.completed || !prev[i]) return;
      before.push(prev[i]);
      now.push({ stages: s.parts[partIndex].stages.map((st) => ({ weightKg: round(displayToKg(Number(st.weight) || 0, units) || 0, 2), reps: Number(st.reps) || 0 })) });
    });
  const c = compareStats(statsOfSets(before, exercise.loadType), statsOfSets(now, exercise.loadType));
  return c.metrics.reps ? { sets: now.length, ...c } : null;
}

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
        if (s.parts.some((p) => p.stages.some((st) => st.reps !== '' || (st.weight !== '' && !untouched(st))))) filledOpen += 1;
      }
    }
  }
  return { done, open, filledOpen };
}

/** Totals computed locally from the payload (used when the save is queued offline). */
export function localTotals(payload) {
  return sessionTotals(payload);
}
