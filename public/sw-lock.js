/* Lock-screen workout card: the rules, with no browser APIs, so tests can run them.
 * Loaded by sw.js. The app hands over a snapshot of the unfinished sets when it goes to the
 * background (lib/client/lockscreen.js); from then on the service worker can move through
 * the workout by itself, because Android freezes the page shortly after the phone locks.
 *
 * state: {
 *   clientId, lock, alert, vibrate,                 // which notifications are wanted
 *   rest: { endsAt, duration, label } | null,
 *   current,                                        // index into exercises
 *   exercises: [{ uid, name, sets: [{ uid, label, detail, ready, restSec, restLabel }] }]
 * }
 * Chrome on Android shows two buttons at most, so each card has the two that matter then.
 */
self.LockCard = (() => {
  const RESTING = [
    { action: 'more-rest', title: '+30 s' },
    { action: 'skip-rest', title: 'Skip rest' },
  ];
  const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  const resting = (state, now) => !!state.rest && state.rest.endsAt > now;
  const exercise = (state) => state.exercises[state.current] || null;

  /** The next exercise with work left after `from`, wrapping round; `from` itself if it is the only one. */
  function nextIndex(state, from) {
    const n = state.exercises.length;
    for (let i = 1; i <= n; i++) if (state.exercises[(from + i) % n].sets.length) return (from + i) % n;
    return from;
  }

  /** What the notification should say right now. */
  function card(state, now) {
    const ex = exercise(state);
    const set = ex?.sets[0];
    if (!set) {
      if (resting(state, now)) return { title: `Rest until ${clock(state.rest.endsAt)}`, body: 'That was the last set.', actions: RESTING, at: state.rest.endsAt };
      return { title: 'All sets done', body: 'Tap to finish and save your workout.', actions: [] };
    }
    const detail = set.detail || 'Tap to enter your numbers';
    if (resting(state, now)) return { title: `Rest until ${clock(state.rest.endsAt)}`, body: `Next: ${ex.name}\n${set.label} · ${detail}`, actions: RESTING, at: state.rest.endsAt };
    const actions = [];
    if (set.ready) actions.push({ action: 'set-done', title: 'Set done' });
    if (nextIndex(state, state.current) !== state.current) actions.push({ action: 'next-exercise', title: 'Next exercise' });
    return { title: ex.name, body: `${set.label} · ${detail}${set.ready ? '' : '\nTap to enter your numbers'}`, actions };
  }

  /**
   * Applies a button. Returns { state, change } where `change` is what the app replays on its
   * own copy of the workout, or null if the button no longer applies (a double tap, say).
   */
  function act(state, action, now) {
    const base = { clientId: state.clientId, at: now };
    if (action === 'more-rest') {
      const left = resting(state, now) ? state.rest : null;
      if (!left) return null;
      const rest = { ...left, endsAt: left.endsAt + 30000, duration: left.duration + 30 };
      return { state: { ...state, rest }, change: { ...base, type: 'rest', rest } };
    }
    if (action === 'skip-rest') return state.rest ? { state: { ...state, rest: null }, change: { ...base, type: 'rest', rest: null } } : null;
    if (action === 'next-exercise') {
      const current = nextIndex(state, state.current);
      if (current === state.current) return null;
      return { state: { ...state, current }, change: { ...base, type: 'focus', entryUid: state.exercises[current].uid } };
    }
    if (action === 'set-done') {
      const ex = exercise(state);
      const set = ex?.sets[0];
      if (!set?.ready || resting(state, now)) return null;
      const exercises = state.exercises.map((e, i) => (i === state.current ? { ...e, sets: e.sets.slice(1) } : e));
      const rest = set.restSec > 0 ? { endsAt: now + set.restSec * 1000, duration: set.restSec, label: set.restLabel || 'Rest' } : null;
      const next = { ...state, exercises, rest };
      if (!exercises[state.current].sets.length) next.current = nextIndex(next, state.current);
      return { state: next, change: { ...base, type: 'complete', entryUid: ex.uid, setUid: set.uid, rest } };
    }
    return null;
  }

  return { card, act, resting };
})();
