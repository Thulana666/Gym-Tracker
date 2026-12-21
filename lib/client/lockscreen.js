// Pure helpers behind the lock-screen workout card: what the service worker is told about the
// workout, and how its button presses are applied back. The card itself is in public/sw-lock.js.
import { resolveSet, restAfter, restLabel, completeSetIn, carryWeight } from './workoutState.js';

const STALE_MS = 3 * 60 * 60 * 1000;

function setDetail(state, entry, set, parts) {
  const text = parts.map(({ weight, reps }, i) => {
    const ex = entry.exercises[i];
    if (!(Number(reps) > 0)) return '';
    const load = Number(weight) > 0 ? `${ex.loadType === 'bodyweight' ? '+' : ''}${weight} ${state.units} × ` : '';
    return `${entry.exercises.length > 1 ? `${'ABCD'[i]} ` : ''}${load}${reps}${ex.loadType === 'duration' ? ' s' : load ? '' : ' reps'}`;
  });
  if (text.some((t) => !t)) return set.isWarmup ? '' : `target ${entry.repMin}–${entry.repMax}`;
  return text.join(' + ') + (set.parts.some((p) => p.stages.length > 1) ? ' + drop' : '');
}

/**
 * The unfinished part of the workout for the service worker, or null when there is nothing
 * to show: no workout, a paused one, or one left open and forgotten hours ago.
 */
export function lockSnapshot(state, prefill, { lock = true, alert = true, vibrate = true } = {}, now = Date.now()) {
  if (!state?.entries?.length || state.pausedAt) return null;
  if (now - (state.updatedAt || state.startedAt || 0) > STALE_MS) return null;
  const exercises = state.entries.map((entry) => {
    const e = structuredClone(entry); // sets are played through below to know the later weights
    const working = e.sets.filter((x) => !x.isWarmup);
    return {
      uid: e.uid,
      name: e.exercises.map((x) => x.name).join(' + '),
      sets: e.skipped
        ? []
        : e.sets
            .filter((x) => !x.completed)
            .map((set) => {
              const { parts, missing } = resolveSet(state, e, set, prefill);
              if (!missing) {
                parts.forEach((p, i) => (set.parts[i].stages[0].weight = p.weight));
                carryWeight(e, set);
              }
              return {
                uid: set.uid,
                label: set.isWarmup ? 'Warm-up' : `Set ${working.indexOf(set) + 1} of ${working.length}`,
                detail: setDetail(state, e, set, parts),
                ready: !missing,
                restSec: restAfter(state, e, set),
                restLabel: restLabel(e),
              };
            }),
    };
  });
  // Start from the exercise in focus, or the next one with sets left.
  const n = exercises.length;
  const focus = Math.min(Math.max(0, state.focus || 0), n - 1);
  let current = focus;
  for (let i = 0; i < n; i++)
    if (exercises[(focus + i) % n].sets.length) {
      current = (focus + i) % n;
      break;
    }
  const rest = state.rest && state.rest.endsAt > now ? state.rest : null;
  return { clientId: state.clientId, lock, alert, vibrate, rest, current, exercises };
}

/** Replays lock-screen presses on a draft of the workout. Presses from another workout are ignored. */
export function applyLockChanges(s, changes, prefill) {
  const prs = [];
  for (const c of changes) {
    if (c.clientId !== s.clientId) continue;
    if (c.type === 'complete') {
      const set = s.entries.find((e) => e.uid === c.entryUid)?.sets.find((x) => x.uid === c.setUid);
      if (!set || set.completed) continue;
      const r = completeSetIn(s, { entryUid: c.entryUid, setUid: c.setUid, prefill, now: c.at });
      if (r.error) continue;
      prs.push(...(r.prs || []));
      s.rest = c.rest;
    } else if (c.type === 'rest') s.rest = c.rest;
    else if (c.type === 'focus') {
      const i = s.entries.findIndex((e) => e.uid === c.entryUid);
      if (i !== -1) s.focus = i;
    }
  }
  return { prs };
}
