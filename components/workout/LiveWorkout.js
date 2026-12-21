'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion, Reorder } from 'motion/react';
import { ChevronLeft, Pause, Play, Timer, Flag, Plus, HeartPulse, X, Search, Dumbbell } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { Input, NumberInput, Select, Textarea, Toggle, Segmented } from '@/components/ui/Form';
import { EmptyState, Skeleton } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import EntryCard from './EntryCard';
import ExercisePicker from './ExercisePicker';
import RestTimer from './RestTimer';
import { get, post } from '@/lib/client/api';
import { getCached, invalidate } from '@/lib/client/useApi';
import { loadActive, saveActive, clearActive, loadCtx, saveCtx, saveSummary } from '@/lib/client/activeWorkout';
import { buildWorkout, makeEntry, snap, suggestionFor, toPayload, progressCounts, localTotals, elapsedSec } from '@/lib/client/workoutState';
import { checkSetPR, bumpBests, PR_LABEL } from '@/lib/calc/prs';
import { displayToKg, kgToDisplay, round } from '@/lib/units';
import { fmtClock } from '@/lib/dates';
import { CARDIO_TYPES } from '@/lib/constants';
import { primeAudio, vibrate } from '@/lib/client/media';
import styles from './workout.module.css';

const clone = (v) => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)));

function Clock({ w }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (w.pausedAt) return;
    const id = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [w.pausedAt]);
  return <span className={styles.clock}>{fmtClock(elapsedSec(w))}</span>;
}

function useWakeLock(enabled) {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let lock = null;
    let alive = true;
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
      } catch {}
    };
    const onVis = () => document.visibilityState === 'visible' && alive && request();
    request();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVis);
      lock?.release?.().catch(() => {});
    };
  }, [enabled]);
}

/** Swap an exercise for a programme alternative or anything from the library. */
function SwapModal({ entry, exercises, open, onClose, onSwap, onLibrary }) {
  if (!entry) return null;
  return (
    <Modal open={open} onClose={onClose} title="Swap exercise" size="sm">
      <div className="stack">
        {entry.exercises.map((x, slot) => {
          const options = (entry.options?.[slot] || []).filter((id) => id !== x.exerciseId && exercises[id]);
          return (
            <div key={slot} className="stack-sm">
              <span className="xs muted">{entry.exercises.length > 1 ? `${'AB'[slot]} · currently ${x.name}` : `Currently ${x.name}`}</span>
              {options.map((id) => (
                <button key={id} type="button" className={styles.swapOption} onClick={() => onSwap(slot, exercises[id])}>
                  <strong className="small">{exercises[id].name}</strong>
                  <span className="xs muted">Programme alternative</span>
                </button>
              ))}
              <button type="button" className={styles.swapOption} onClick={() => onLibrary(slot)}>
                <span className="row small">
                  <Search size={15} /> Search the library
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

function FinishSheet({ open, onClose, w, setW, onSave, saving }) {
  const counts = progressCounts(w);
  const c = w.cardio;
  const setC = (k) => (v) => setW((s) => void (s.cardio[k] = v?.target ? v.target.value : v));
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Finish workout"
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep training
          </Button>
          <Button variant="primary" icon={Flag} onClick={onSave} loading={saving} disabled={!counts.done}>
            Save workout
          </Button>
        </>
      }
    >
      <div className="stack">
        {!counts.done ? (
          <p className="error-text">Complete at least one working set to save, or cancel the workout instead.</p>
        ) : (
          <p className="small">
            <b>{counts.done}</b> working sets completed.
            {counts.open > 0 && (
              <span className="muted">
                {' '}
                {counts.open} unfinished {counts.open === 1 ? 'set is' : 'sets are'} not saved
                {counts.filledOpen ? `, including ${counts.filledOpen} with numbers typed in but not ticked` : ''}.
              </span>
            )}
          </p>
        )}
        <div className="form-grid">
          <NumberInput label="Bodyweight today" suffix={w.units} value={w.bodyweight} onChange={(v) => setW((s) => void (s.bodyweight = v))} hint="Used for bodyweight exercise volume." />
        </div>
        <Textarea label="Session notes" rows={2} maxLength={1000} value={w.notes} onChange={(e) => setW((s) => void (s.notes = e.target.value))} placeholder="Energy, pump, anything worth remembering" />
        <div className="divider" />
        <Toggle
          checked={c.include}
          onChange={(v) => setW((s) => void (s.cardio.include = v))}
          label={c.planned ? `Cardio (planned ${c.target} min)` : 'Add cardio'}
          description={c.planned ? 'Log what you did after lifting.' : 'Log a cardio block with this session.'}
        />
        {c.include && (
          <div className="form-grid">
            <Select label="Type" value={c.type} onChange={setC('type')} options={CARDIO_TYPES} />
            <NumberInput label="Duration" suffix="min" value={c.minutes} onChange={setC('minutes')} decimal={false} />
            <NumberInput label="Incline" suffix="%" value={c.inclinePct} onChange={setC('inclinePct')} />
            <NumberInput label="Speed" suffix="km/h" value={c.speedKmh} onChange={setC('speedKmh')} />
            <NumberInput label="Distance" suffix="km" value={c.distanceKm} onChange={setC('distanceKm')} />
            <NumberInput label="Average heart rate" suffix="bpm" value={c.avgHr} onChange={setC('avgHr')} decimal={false} />
            <NumberInput label="Calories (from machine)" suffix="kcal" value={c.calories} onChange={setC('calories')} decimal={false} />
            <div className="field">
              <span className="label">Intensity</span>
              <Segmented
                size="sm"
                ariaLabel="Cardio intensity"
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'moderate', label: 'Moderate' },
                  { value: 'high', label: 'High' },
                ]}
                value={c.intensity}
                onChange={setC('intensity')}
              />
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

export default function LiveWorkout() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [w, setWState] = useState(undefined); // undefined = loading, null = nothing active
  const [ctx, setCtx] = useState({ prefill: {}, exercises: {} });
  const [conflict, setConflict] = useState(null);
  const [startError, setStartError] = useState(null);
  const [picker, setPicker] = useState(null); // { mode: 'add' } | { mode: 'replace', uid, slot }
  const [swap, setSwap] = useState(null);
  const [finishing, setFinishing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [restOpen, setRestOpen] = useState(false);
  const started = useRef(false);

  // Every change is written to localStorage immediately.
  const setW = useCallback((fn) => {
    setWState((prev) => {
      if (!prev) return prev;
      const next = clone(prev);
      const r = fn(next);
      return r && typeof r === 'object' && r.entries ? r : next;
    });
  }, []);
  const wRef = useRef(w);
  useEffect(() => {
    wRef.current = w;
    if (w) saveActive(w);
  }, [w]);

  /** Applies a change to the latest state right away and returns the callback's result. */
  const mutateNow = (fn) => {
    const base = wRef.current;
    if (!base) return null;
    const next = clone(base);
    const result = fn(next);
    if (result?.abort) return result;
    wRef.current = next;
    setWState(next);
    return result;
  };

  const prefs = w?.settings?.prefs || {};
  useWakeLock(!!w && prefs.wakeLock !== false);

  const mergeCtx = useCallback((res) => {
    setCtx((c) => {
      const next = { prefill: { ...c.prefill, ...(res.prefill || {}) }, exercises: { ...c.exercises, ...(res.exercises || {}) } };
      saveCtx(next);
      return next;
    });
  }, []);

  const start = useCallback(
    async ({ templateId, sessionId, empty }) => {
      const url = templateId ? `/api/workouts/prefill?templateId=${templateId}` : sessionId ? `/api/workouts/prefill?sessionId=${sessionId}` : '/api/workouts/prefill';
      let res;
      try {
        res = await get(url);
      } catch (e) {
        res = getCached(url);
        if (!res) {
          setStartError(e.status === 0 ? 'You are offline and this workout has not been opened on this device before. Open it once while online to use it offline.' : e.message);
          setWState(null);
          return;
        }
        toast.offline('Offline: using the copy of your programme saved on this device.');
      }
      const state = buildWorkout(res, { templateId, empty });
      state.bests = Object.fromEntries(Object.entries(res.prefill || {}).map(([id, p]) => [id, p.bests]));
      const c = { prefill: res.prefill || {}, exercises: res.exercises || {} };
      saveCtx(c);
      setCtx(c);
      saveActive(state);
      setWState(state);
      router.replace('/workout/live');
    },
    [router, toast]
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const active = loadActive();
    const templateId = params.get('templateId');
    const sessionId = params.get('sessionId');
    const empty = params.get('empty') === '1';
    const wants = templateId || sessionId || empty;
    if (active) {
      setCtx(loadCtx());
      setWState(active);
      if (wants && !(templateId && active.templateId === templateId)) setConflict({ templateId, sessionId, empty });
      else if (wants) router.replace('/workout/live');
      return;
    }
    if (!wants) {
      setWState(null);
      return;
    }
    start({ templateId, sessionId, empty });
  }, [params, router, start]);

  const updateEntry = (uid) => (fn) =>
    setW((s) => {
      const e = s.entries.find((x) => x.uid === uid);
      if (e) fn(e);
    });

  const addExercises = async (docs, { replace } = {}) => {
    const ids = docs.map((d) => String(d._id));
    const missing = ids.filter((id) => !ctx.prefill[id]);
    let res = { prefill: {}, exercises: {} };
    if (missing.length) {
      try {
        res = await get(`/api/workouts/prefill?exerciseIds=${missing.join(',')}`);
        mergeCtx(res);
      } catch {
        toast.offline('Offline: previous numbers for this exercise are not available.');
      }
    }
    const prefill = { ...ctx.prefill, ...res.prefill };
    const exMap = { ...ctx.exercises, ...res.exercises };
    setW((s) => {
      s.bests = s.bests || {};
      for (const id of ids) if (prefill[id]?.bests && !s.bests[id]) s.bests[id] = prefill[id].bests;
      const full = docs.map((d) => exMap[String(d._id)] || d);
      if (!replace) {
        const entry = makeEntry(full, { settings: s.settings });
        entry.suggestion = suggestionFor(entry, prefill, exMap, s.settings?.prefs?.progressionSessions || 1, s.units);
        s.entries.push(entry);
        s.focus = s.entries.length - 1;
        return;
      }
      const idx = s.entries.findIndex((x) => x.uid === replace.uid);
      if (idx === -1) return;
      const e = s.entries[idx];
      const newSnap = snap(full[0]);
      const anyDone = e.sets.some((x) => x.completed);
      if (anyDone) {
        // Keep finished sets with the original exercise; continue the rest with the new one.
        const remaining = e.sets.filter((x) => !x.completed);
        e.sets = e.sets.filter((x) => x.completed);
        const exs = e.exercises.map((x, i) => (i === replace.slot ? full[0] : exMap[x.exerciseId] || { ...x, _id: x.exerciseId }));
        const next = makeEntry(exs, { section: e.section, sets: Math.max(1, remaining.length), repMin: e.repMin, repMax: e.repMax, restSec: e.restSec, technique: e.technique, settings: s.settings });
        next.options = e.options;
        next.suggestion = suggestionFor(next, prefill, exMap, s.settings?.prefs?.progressionSessions || 1, s.units);
        s.entries.splice(idx + 1, 0, next);
      } else {
        e.exercises[replace.slot] = newSnap;
        for (const set of e.sets) set.parts[replace.slot] = { stages: set.parts[replace.slot].stages.map(() => ({ weight: '', reps: '' })), rir: '', rpe: '' };
        e.suggestion = suggestionFor({ ...e, suggestion: null }, prefill, exMap, s.settings?.prefs?.progressionSessions || 1, s.units);
      }
    });
  };

  const completeSet = (entryUid, setUid) => {
    primeAudio();
    const feedback = mutateNow((s) => {
      let feedback = null;
      const ei = s.entries.findIndex((x) => x.uid === entryUid);
      const e = s.entries[ei];
      const set = e?.sets.find((x) => x.uid === setUid);
      if (!set) return;
      if (set.completed) {
        set.completed = false;
        set.completedAt = null;
        set.prTypes = [];
        return null;
      }
      // Empty fields take the value shown as a placeholder (last time or the accepted target).
      const workIndex = e.sets.filter((x) => !x.isWarmup).indexOf(set);
      for (let i = 0; i < set.parts.length; i++) {
        const st = set.parts[i].stages[0];
        const ex = e.exercises[i];
        const prevSets = (ctx.prefill[ex.exerciseId]?.last?.sets || []).filter((x) => !x.isWarmup);
        const prev = set.isWarmup ? null : prevSets[workIndex] || prevSets[prevSets.length - 1];
        if (st.weight === '') {
          if (!set.isWarmup && e.suggestion?.status === 'accepted' && e.exercises.length === 1) st.weight = String(e.suggestion.display);
          else if (prev?.stages?.[0]) st.weight = String(round(kgToDisplay(prev.stages[0].weightKg || 0, s.units), 2));
          else st.weight = ex.loadType === 'weighted' ? '' : '0';
        }
        if (st.reps === '' && prev?.stages?.[0]?.reps) st.reps = String(prev.stages[0].reps);
        if (!(Number(st.reps) > 0)) return { abort: true, error: `Enter the reps for ${ex.name}.` };
        if (ex.loadType === 'weighted' && st.weight === '') return { abort: true, error: `Enter the weight for ${ex.name}.` };
      }
      set.completed = true;
      set.completedAt = Date.now();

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
          feedback = { prs: hits };
        }
      }

      // Rest timer
      if (s.settings?.prefs?.autoRestTimer !== false) {
        const dur = set.isWarmup ? Math.min(60, e.restSec || 60) : e.restSec || 90;
        if (dur > 0) s.rest = { endsAt: Date.now() + dur * 1000, duration: dur, label: e.kind === 'superset' ? 'Rest after round' : 'Rest' };
      }

      // Move focus to the next unfinished exercise when this one is done.
      const working = e.sets.filter((x) => !x.isWarmup);
      if (working.length && working.every((x) => x.completed)) {
        const next = s.entries.findIndex((x, i) => i > ei && !x.skipped && x.sets.some((y) => !y.completed && !y.isWarmup));
        if (next !== -1) {
          s.focus = next;
          feedback = { ...(feedback || {}), scrollTo: s.entries[next].uid };
        }
      }
      return feedback;
    });
    if (!feedback) return;
    if (feedback.error) toast.error(feedback.error);
    {
      if (feedback.prs && prefs.prAlerts !== false) {
        if (prefs.vibration !== false) vibrate([60, 40, 60, 40, 120]);
        const u = wRef.current?.units || 'kg';
        const kgText = (v) => `${round(kgToDisplay(v, u), 1)} ${u}`;
        for (const pr of feedback.prs)
          toast.pr(`New PR: ${pr.name}`, {
            body: `${PR_LABEL[pr.type]} · ${pr.type === 'reps' ? `${pr.value} reps at ${kgText(pr.weightKg)}` : pr.type === 'e1rm' ? `${kgText(pr.value)} estimated` : kgText(pr.value)}`,
          });
      }
      if (feedback.scrollTo) setTimeout(() => document.getElementById(`entry-${feedback.scrollTo}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
    }
  };

  const decideSuggestion = async (entry, status) => {
    const sg = entry.suggestion;
    const ex = entry.exercises[0];
    setW((s) => {
      const e = s.entries.find((x) => x.uid === entry.uid);
      if (!e) return;
      if (status === 'rejected') e.suggestion = false;
      else {
        e.suggestion.status = 'accepted';
        for (const set of e.sets) if (!set.isWarmup && !set.completed && set.parts[0].stages[0].weight === '') set.parts[0].stages[0].weight = String(sg.display);
      }
    });
    try {
      await post('/api/progress/recommendations', { exerciseId: ex.exerciseId, basedOnSessionId: sg.basedOnSessionId, fromWeightKg: sg.fromWeightKg, toWeightKg: sg.toWeightKg, status }, { offline: true });
    } catch (e) {
      toast.error(e);
    }
  };

  const togglePause = () =>
    setW((s) => {
      if (s.pausedAt) {
        s.pausedMs = (s.pausedMs || 0) + (Date.now() - s.pausedAt);
        s.pausedAt = null;
      } else s.pausedAt = Date.now();
    });

  const save = async () => {
    setSaving(true);
    const payload = toPayload(w);
    try {
      const res = await post('/api/workouts', payload, { offline: true });
      saveSummary({
        payload,
        units: w.units,
        totals: res.session?.totals || localTotals(payload),
        prs: res.queued ? w.prs || [] : res.prs || [],
        livePrs: w.prs || [],
        previous: res.previous || null,
        sessionId: res.session?._id || null,
        queued: !!res.queued,
        newAchievements: res.newAchievements || [],
      });
      clearActive();
      invalidate('/api/');
      router.replace('/workout/summary');
    } catch (e) {
      toast.error(e.message || 'Could not save the workout. It is still on this device; try again.');
      setSaving(false);
    }
  };

  const cancel = () => {
    clearActive();
    router.replace('/workout');
  };

  const nav = useMemo(
    () =>
      (w?.entries || []).map((e) => {
        const working = e.sets.filter((x) => !x.isWarmup);
        return { uid: e.uid, name: e.exercises.map((x) => x.name).join(' + '), done: working.length > 0 && working.every((x) => x.completed), skipped: e.skipped };
      }),
    [w]
  );

  if (w === undefined)
    return (
      <div className={styles.live}>
        <div className="stack" style={{ padding: 16 }}>
          <Skeleton h={56} r={18} />
          <Skeleton h={220} r={22} />
          <Skeleton h={220} r={22} />
        </div>
      </div>
    );

  if (w === null)
    return (
      <div className={styles.live}>
        <div style={{ padding: '80px 16px' }}>
          <EmptyState
            icon={Dumbbell}
            title={startError ? 'Could not start the workout' : 'No workout in progress'}
            action={
              <Link href="/workout" className="btn btn-primary">
                Choose a workout
              </Link>
            }
          >
            {startError || 'Start today’s session or any template from the Workout page.'}
          </EmptyState>
        </div>
      </div>
    );

  const trackRpe = !!w.settings?.trackRpe;

  return (
    <div className={styles.live}>
      <header className={styles.liveBar}>
        <Link href="/workout" className={styles.iconBtn} aria-label="Minimise workout. It keeps running">
          <ChevronLeft size={20} />
        </Link>
        <div className={styles.liveTitle}>
          <strong className="truncate">{w.templateName}</strong>
          <span className="xs muted">
            <Clock w={w} /> {w.pausedAt ? '· paused' : ''}
          </span>
        </div>
        <button type="button" className={styles.iconBtn} onClick={() => setRestOpen(true)} aria-label="Start a rest timer">
          <Timer size={19} />
        </button>
        <button type="button" className={styles.iconBtn} onClick={togglePause} aria-label={w.pausedAt ? 'Resume workout' : 'Pause workout'}>
          {w.pausedAt ? <Play size={19} /> : <Pause size={19} />}
        </button>
        <Button size="sm" variant="primary" icon={Flag} onClick={() => setFinishing(true)}>
          Finish
        </Button>
      </header>

      <nav className={styles.exNav} aria-label="Exercises">
        {nav.map((n, i) => (
          <button
            key={n.uid}
            type="button"
            className={`${styles.exChip} ${w.focus === i ? styles.exChipOn : ''} ${n.done ? styles.exChipDone : ''} ${n.skipped ? styles.exChipSkip : ''}`}
            onClick={() => {
              setW((s) => void (s.focus = i));
              document.getElementById(`entry-${n.uid}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          >
            <span className={styles.exChipNum}>{i + 1}</span>
            <span className="truncate">{n.name}</span>
          </button>
        ))}
      </nav>

      <main className={styles.liveBody}>
        {!w.entries.length && (
          <EmptyState icon={Dumbbell} title="Empty workout" action={<Button variant="primary" icon={Plus} onClick={() => setPicker({ mode: 'add' })}>Add exercise</Button>}>
            Add exercises as you go. Pick two at once to pair them as a superset.
          </EmptyState>
        )}
        <Reorder.Group axis="y" values={w.entries} onReorder={(list) => setW((s) => void (s.entries = list.map((x) => s.entries.find((y) => y.uid === x.uid))))} className={styles.entries}>
          {w.entries.map((e, i) => (
            <EntryCard
              key={e.uid}
              entry={e}
              index={i}
              units={w.units}
              prefill={ctx.prefill}
              exerciseInfo={ctx.exercises}
              focused={w.focus === i}
              trackRpe={trackRpe}
              onFocus={() => w.focus !== i && setW((s) => void (s.focus = i))}
              onUpdate={updateEntry(e.uid)}
              onComplete={(setUid) => completeSet(e.uid, setUid)}
              onRemove={() => setW((s) => void (s.entries = s.entries.filter((x) => x.uid !== e.uid)))}
              onReplace={() => setSwap(e.uid)}
              onSuggestion={(status) => decideSuggestion(e, status)}
            />
          ))}
        </Reorder.Group>

        {w.cardio?.planned && (
          <div className={styles.cardioNote}>
            <HeartPulse size={18} aria-hidden />
            <div className="grow">
              <strong className="small">Cardio after lifting · {w.cardio.target} min</strong>
              <p className="xs muted">Log type, time and incline when you finish the workout.</p>
            </div>
          </div>
        )}

        <div className={styles.liveFoot}>
          <Button variant="glass" icon={Plus} onClick={() => setPicker({ mode: 'add' })}>
            Add exercise
          </Button>
          <Button variant="primary" icon={Flag} onClick={() => setFinishing(true)}>
            Finish workout
          </Button>
          <Button variant="ghost" icon={X} onClick={() => setCancelOpen(true)} className={styles.cancelBtn}>
            Cancel workout
          </Button>
        </div>
      </main>

      <RestTimer
        rest={w.rest}
        onChange={(rest) => setW((s) => void (s.rest = rest))}
        sound={prefs.sound !== false}
        vibration={prefs.vibration !== false}
        notify={prefs.restNotify === true}
      />
      {restOpen && (
        <Modal open={restOpen} onClose={() => setRestOpen(false)} title="Rest timer" size="sm">
          <div className={styles.restPresets}>
            {[30, 60, 90, 120, 180].map((sec) => (
              <button
                key={sec}
                type="button"
                className="chip"
                onClick={() => {
                  primeAudio();
                  setW((s) => void (s.rest = { endsAt: Date.now() + sec * 1000, duration: sec, label: 'Rest' }));
                  setRestOpen(false);
                }}
              >
                {sec < 60 ? `${sec}s` : `${sec / 60} min`}
              </button>
            ))}
          </div>
          <CustomRest
            onStart={(sec) => {
              primeAudio();
              setW((s) => void (s.rest = { endsAt: Date.now() + sec * 1000, duration: sec, label: 'Rest' }));
              setRestOpen(false);
            }}
          />
        </Modal>
      )}

      <AnimatePresence>
        {w.pausedAt && (
          <motion.div className={styles.paused} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <span className="eyebrow">Paused</span>
            <span className={styles.restBig}>
              <Clock w={w} />
            </span>
            <p className="small muted">The workout clock is stopped. Your sets are saved on this device.</p>
            <Button variant="primary" size="lg" icon={Play} onClick={togglePause}>
              Resume
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      <ExercisePicker
        open={!!picker}
        onClose={() => setPicker(null)}
        max={picker?.mode === 'replace' ? 1 : 2}
        title={picker?.mode === 'replace' ? 'Replace exercise' : 'Add exercise'}
        confirmLabel={picker?.mode === 'replace' ? 'Replace' : undefined}
        exclude={picker?.mode === 'replace' ? [] : w.entries.flatMap((e) => e.exercises.map((x) => x.exerciseId))}
        onPick={(docs) => {
          const p = picker;
          setPicker(null);
          addExercises(docs, p?.mode === 'replace' ? { replace: { uid: p.uid, slot: p.slot } } : {});
        }}
      />

      <SwapModal
        open={!!swap}
        entry={w.entries.find((e) => e.uid === swap)}
        exercises={ctx.exercises}
        onClose={() => setSwap(null)}
        onSwap={(slot, ex) => {
          const uid = swap;
          setSwap(null);
          addExercises([ex], { replace: { uid, slot } });
        }}
        onLibrary={(slot) => {
          const uid = swap;
          setSwap(null);
          setPicker({ mode: 'replace', uid, slot });
        }}
      />

      <FinishSheet open={finishing} onClose={() => setFinishing(false)} w={w} setW={setW} onSave={save} saving={saving} />

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={cancel}
        danger
        title="Cancel this workout?"
        message="Everything logged in this session will be discarded. This cannot be undone."
        confirmLabel="Discard workout"
      />

      <ConfirmDialog
        open={!!conflict}
        onClose={() => {
          setConflict(null);
          router.replace('/workout/live');
        }}
        onConfirm={() => {
          const c = conflict;
          setConflict(null);
          clearActive();
          start(c);
        }}
        danger
        title="A workout is already in progress"
        message={`“${w.templateName}” is still running. Keep it, or discard it and start the new one?`}
        confirmLabel="Discard and start new"
      />
    </div>
  );
}

function CustomRest({ onStart }) {
  const [min, setMin] = useState('');
  const [sec, setSec] = useState('');
  const total = (Number(min) || 0) * 60 + (Number(sec) || 0);
  return (
    <div className="stack" style={{ marginTop: 16 }}>
      <span className="label">Custom</span>
      <div className="row">
        <Input aria-label="Minutes" inputMode="numeric" placeholder="min" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, '').slice(0, 2))} />
        <Input aria-label="Seconds" inputMode="numeric" placeholder="sec" value={sec} onChange={(e) => setSec(e.target.value.replace(/\D/g, '').slice(0, 2))} />
        <Button variant="primary" disabled={total < 5} onClick={() => onStart(total)}>
          Start
        </Button>
      </div>
    </div>
  );
}
