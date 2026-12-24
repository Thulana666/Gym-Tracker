'use client';
import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Pencil, Copy, Repeat, Trash2, Trophy, Plus, X, Save, ChevronLeft, HeartPulse, StickyNote, ArrowLeftRight } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { Input, NumberInput, Textarea } from '@/components/ui/Form';
import { PageHeader, CardsSkeleton, ErrorState, Stat } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import { useApi, invalidate } from '@/lib/client/useApi';
import { put, post, del } from '@/lib/client/api';
import { newClientId } from '@/lib/client/ids';
import { snap } from '@/lib/client/workoutState';
import { useUnits, useModeName } from '@/components/app/ProfileContext';
import WeightHint from '@/components/workout/WeightHint';
import ExercisePicker from '@/components/workout/ExercisePicker';
import ShareButton from '@/components/app/ShareButton';
import { PR_LABEL } from '@/lib/calc/prs';
import { workoutCard } from '@/lib/calc/shareCards';
import { CARDIO_LABEL, weightHint } from '@/lib/constants';
import { fmtDate, fmtDuration, todayKey } from '@/lib/dates';
import { kgToDisplay, displayToKg, round, fmtNumber } from '@/lib/units';
import styles from './session.module.css';

const toDisplay = (kg, u) => String(round(kgToDisplay(kg || 0, u), 2));

function toEditable(session, u) {
  return {
    templateName: session.templateName,
    dateKey: session.dateKey,
    durationMin: String(Math.round((session.durationSec || 0) / 60)),
    bodyweight: session.bodyweightKg ? toDisplay(session.bodyweightKg, u) : '',
    notes: session.notes || '',
    entries: session.entries.map((e) => ({
      ...e,
      sets: e.sets.map((s) => ({
        ...s,
        parts: s.parts.map((p) => ({ ...p, stages: p.stages.map((st) => ({ weight: toDisplay(st.weightKg, u), reps: String(st.reps) })) })),
      })),
    })),
  };
}

function fromEditable(ed, session, u) {
  const startedAt = new Date(session.startedAt);
  if (ed.dateKey !== session.dateKey) {
    const [y, m, d] = ed.dateKey.split('-').map(Number);
    startedAt.setFullYear(y, m - 1, d);
  }
  const durationSec = Math.max(0, Math.round(Number(ed.durationMin) * 60) || 0);
  return {
    templateName: ed.templateName.trim() || 'Workout',
    dateKey: ed.dateKey,
    startedAt: startedAt.toISOString(),
    endedAt: new Date(startedAt.getTime() + durationSec * 1000).toISOString(),
    durationSec,
    bodyweightKg: ed.bodyweight ? displayToKg(Number(ed.bodyweight), u) : undefined,
    notes: ed.notes,
    entries: ed.entries
      .map((e, i) => {
        const { _id, ...rest } = e;
        const sets = e.sets
          .map((s, n) => ({
            setNumber: n + 1,
            isWarmup: !!s.isWarmup,
            completed: true,
            completedAt: s.completedAt ? new Date(s.completedAt).toISOString() : null,
            notes: s.notes || '',
            parts: s.parts.map((p) => ({
              ...(p.rir != null ? { rir: p.rir } : {}),
              ...(p.rpe != null ? { rpe: p.rpe } : {}),
              stages: p.stages
                .filter((st) => Number(st.reps) > 0)
                .map((st) => ({ weightKg: round(displayToKg(Number(st.weight) || 0, u), 3), reps: Math.round(Number(st.reps)) })),
            })),
          }))
          .filter((s) => s.parts.every((p) => p.stages.length));
        return {
          ...rest,
          order: i,
          skipped: !sets.length,
          exercises: e.exercises.map((x) => ({ ...x, exerciseId: String(x.exerciseId) })),
          sets,
        };
      }),
  };
}

function SetLine({ set, entry, u }) {
  const work = set.parts.map((p, i) => {
    const top = p.stages[0];
    if (!top) return '—';
    const ex = entry.exercises[i];
    const w = ex.loadType === 'bodyweight' ? (top.weightKg ? `BW+${round(kgToDisplay(top.weightKg, u), 1)}` : 'BW') : `${round(kgToDisplay(top.weightKg, u), 1)}`;
    const drops = p.stages.slice(1).map((st) => `${round(kgToDisplay(st.weightKg, u), 1)}×${st.reps}`);
    const unitStr = ex.loadType === 'duration' ? 's' : '';
    return (
      <span key={i} className={styles.part}>
        {entry.exercises.length > 1 && <span className={styles.letter}>{'ABCD'[i]}</span>}
        <b>
          {w}
          {ex.loadType === 'weighted' ? ` ${u}` : ''} × {top.reps}
          {unitStr}
        </b>
        {p.rir != null && <span className="xs muted"> RIR {p.rir}</span>}
        {p.rpe != null && <span className="xs muted"> RPE {p.rpe}</span>}
        {drops.length > 0 && <span className={styles.drops}> → {drops.join(' → ')}</span>}
      </span>
    );
  });
  return <span className={styles.parts}>{work}</span>;
}

function EditEntry({ entry, onChange, onSwap, u }) {
  const setStage = (si, pi, gi, k, v) =>
    onChange((e) => {
      e.sets[si].parts[pi].stages[gi][k] = v;
    });
  return (
    <div className={styles.editEntry}>
      <div className={styles.editHead}>
        {entry.exercises.map((x, slot) => (
          <div key={slot} className={styles.editName}>
            <strong className="small">
              {entry.exercises.length > 1 && <span className={styles.letter}>{'ABCD'[slot]}</span>}
              {x.name}
            </strong>
            <button type="button" className={styles.change} aria-label={`Change ${x.name} to another exercise`} onClick={() => onSwap(slot)}>
              <ArrowLeftRight size={13} aria-hidden /> Change
            </button>
          </div>
        ))}
        <WeightHint exercises={entry.exercises} />
      </div>
      {entry.sets.map((s, si) => (
        <div key={si} className={styles.editSet}>
          <button
            type="button"
            className={`${styles.setNo} ${s.isWarmup ? styles.warm : ''}`}
            onClick={() => onChange((e) => void (e.sets[si].isWarmup = !e.sets[si].isWarmup))}
            title="Toggle warm-up"
          >
            {s.isWarmup ? 'W' : entry.sets.slice(0, si + 1).filter((x) => !x.isWarmup).length}
          </button>
          <div className={styles.editParts}>
            {s.parts.map((p, pi) =>
              p.stages.map((st, gi) => (
                <div key={`${pi}-${gi}`} className={styles.editStage}>
                  <span className="xs muted">{gi > 0 ? 'Drop' : entry.exercises.length > 1 ? 'ABCD'[pi] : ''}</span>
                  <input className={styles.num} inputMode="decimal" aria-label="Weight" value={st.weight} onChange={(ev) => setStage(si, pi, gi, 'weight', ev.target.value.replace(/[^\d.]/g, ''))} />
                  <span className="xs faint">{u}</span>
                  <input className={styles.num} inputMode="numeric" aria-label="Reps" value={st.reps} onChange={(ev) => setStage(si, pi, gi, 'reps', ev.target.value.replace(/\D/g, ''))} />
                  <span className="xs faint">reps</span>
                </div>
              ))
            )}
          </div>
          <button type="button" className={styles.x} aria-label={`Delete set ${si + 1}`} onClick={() => onChange((e) => void e.sets.splice(si, 1))}>
            <X size={15} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className={styles.addSet}
        onClick={() =>
          onChange((e) => {
            const last = e.sets[e.sets.length - 1];
            e.sets.push(
              last
                ? { ...structuredClone(last), isWarmup: false, notes: '' }
                : { isWarmup: false, notes: '', parts: e.exercises.map(() => ({ stages: [{ weight: '', reps: '' }] })) }
            );
          })
        }
      >
        <Plus size={14} /> Add set
      </button>
    </div>
  );
}

export default function SessionPage({ params }) {
  const modeName = useModeName();
  const { id } = use(params);
  const router = useRouter();
  const toast = useToast();
  const u = useUnits();
  const { data, error, loading, reload, mutate } = useApi(`/api/workouts/${id}`);
  const [edit, setEdit] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [dup, setDup] = useState(null);
  const [swap, setSwap] = useState(null); // { entry, slot } while choosing the exercise that was really done

  if (loading)
    return (
      <div className="page">
        <CardsSkeleton count={3} />
      </div>
    );
  if (error && !data)
    return (
      <div className="page">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );

  const s = data.session;
  const prs = data.prs || [];
  const prev = data.previous;
  const prBySet = new Set(prs.map((p) => String(p.exerciseId)));

  const save = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(edit.dateKey) || edit.dateKey > todayKey()) return toast.error('Choose a date that is not in the future.');
    const bad = edit.entries.some((e) => e.sets.some((x) => x.parts.some((p) => p.stages.some((st, gi) => gi === 0 && !(Number(st.reps) > 0)))));
    if (bad) return toast.error('Every set needs reps. Delete empty sets instead.');
    setSaving(true);
    try {
      const res = await put(`/api/workouts/${id}`, fromEditable(edit, s, u));
      mutate({ ...data, session: res.session, prs: res.prs });
      invalidate('/api/');
      setEdit(null);
      toast.success('Workout updated. Records were recalculated.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  // Keeps every set as logged and only corrects which exercise it was.
  const changeExercise = ([ex]) => {
    const { entry, slot } = swap;
    const from = edit.entries[entry].exercises[slot];
    if ((from.loadType === 'duration') !== (ex.loadType === 'duration')) return toast.error(`${ex.name} is logged in ${ex.loadType === 'duration' ? 'seconds' : 'reps'}, so these sets cannot be moved to it.`);
    setEdit((cur) => {
      const next = structuredClone(cur);
      next.entries[entry].exercises[slot] = snap(ex);
      return next;
    });
    setSwap(null);
    const hint = weightHint(ex);
    if (hint && hint !== weightHint(from)) toast.info(`Check the weights: ${ex.name} is logged as ${hint}.`, { duration: 7000 });
  };

  const remove = async () => {
    try {
      await del(`/api/workouts/${id}`);
      invalidate('/api/');
      toast.success('Workout deleted.');
      router.replace('/history');
    } catch (e) {
      toast.error(e.message);
    }
  };

  const duplicate = async () => {
    if (!dup?.dateKey || dup.dateKey > todayKey()) return toast.error('Pick a date that is not in the future.');
    try {
      const res = await post(`/api/workouts/${id}/duplicate`, { dateKey: dup.dateKey, clientId: newClientId() });
      invalidate('/api/');
      setDup(null);
      toast.success(`Copied to ${fmtDate(dup.dateKey)}.`);
      router.push(`/workout/${res.session._id}`);
    } catch (e) {
      toast.error(e.message);
    }
  };

  const t = s.totals || {};

  return (
    <div className="page">
      <Link href="/history" className={`xs muted ${styles.back}`}>
        <ChevronLeft size={14} /> History
      </Link>
      <PageHeader
        eyebrow={fmtDate(s.dateKey, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        title={s.templateName}
        subtitle={s.scheduleMode ? modeName(s.scheduleMode) : undefined}
        actions={
          !edit && (
            <>
              <ShareButton card={workoutCard({ session: s, prs: data.prs, units: u })} />
              <Button variant="glass" icon={Pencil} onClick={() => setEdit(toEditable(s, u))}>
                Edit
              </Button>
              <Link href={`/workout/live?sessionId=${s._id}`} className="btn btn-glass">
                <Repeat size={16} /> Repeat
              </Link>
              <Button variant="ghost" icon={Copy} onClick={() => setDup({ dateKey: todayKey() })}>
                Copy to date
              </Button>
              <Button variant="ghost" icon={Trash2} onClick={() => setConfirmDel(true)} aria-label="Delete workout" />
            </>
          )
        }
      />

      {!edit ? (
        <div className="stack-lg">
          <div className={styles.stats}>
            <Stat label="Duration" value={fmtDuration(s.durationSec)} sub={prev ? `Last time ${fmtDuration(prev.durationSec)}` : undefined} />
            <Stat label="Working sets" value={t.workingSets || 0} sub={prev ? `Last time ${prev.totals?.workingSets ?? 0}` : undefined} />
            <Stat label="Reps" value={fmtNumber(t.reps || 0)} sub={prev ? `Last time ${fmtNumber(prev.totals?.reps ?? 0)}` : undefined} />
            <Stat label="Volume" value={fmtNumber(kgToDisplay(t.volumeKg || 0, u))} unit={u} sub={prev ? `Last time ${fmtNumber(kgToDisplay(prev.totals?.volumeKg || 0, u))} ${u}` : undefined} />
          </div>

          {prs.length > 0 && (
            <Card title="Records set in this session" icon={Trophy}>
              <ul className={styles.prList}>
                {prs.map((p) => (
                  <li key={p._id}>
                    <Trophy size={14} className={styles.prIcon} />
                    <span className="small">
                      <b>{p.exerciseName}</b> · {PR_LABEL[p.type]}:{' '}
                      {p.type === 'reps' ? `${p.reps} reps at ${round(kgToDisplay(p.weightKg, u), 1)} ${u}` : `${fmtNumber(round(kgToDisplay(p.value, u), 1), 1)} ${u}`}
                      {p.previousValue ? <span className="muted"> (was {p.type === 'reps' ? `${p.previousValue} reps` : `${round(kgToDisplay(p.previousValue, u), 1)} ${u}`})</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <div className={styles.entries}>
            {s.entries.filter((e) => !e.skipped).map((e, i) => (
              <Card key={i} tight>
                <div className="between" style={{ alignItems: 'flex-start' }}>
                  <div>
                    <span className="eyebrow">
                      {e.section || (e.kind === 'superset' ? 'Superset' : 'Exercise')}
                      {e.kind === 'superset' && e.section ? ' · superset' : ''}
                    </span>
                    <h3 className={styles.exName}>
                      {e.exercises.map((x) => (
                        <Link key={x.exerciseId} href={`/exercises/${x.exerciseId}`}>
                          {x.name}
                          {prBySet.has(String(x.exerciseId)) && <Trophy size={13} className={styles.prIcon} aria-label="Record" />}
                        </Link>
                      ))}
                    </h3>
                  </div>
                </div>
                <ol className={styles.sets}>
                    {e.sets.map((set, n) => (
                      <li key={n} className={set.isWarmup ? styles.warmRow : ''}>
                        <span className={styles.setNo}>{set.isWarmup ? 'W' : e.sets.slice(0, n + 1).filter((x) => !x.isWarmup).length}</span>
                        <SetLine set={set} entry={e} u={u} />
                        {set.notes && <span className="xs muted">{set.notes}</span>}
                      </li>
                    ))}
                  </ol>
                {e.notes && (
                  <p className={styles.entryNote}>
                    <StickyNote size={12} aria-hidden /> <span>{e.notes}</span>
                  </p>
                )}
              </Card>
            ))}
            {s.entries.some((e) => e.skipped) && (
              <p className={styles.skippedLine}>
                <span className="eyebrow">Not done this session</span>
                <span className="small muted">
                  {s.entries
                    .filter((e) => e.skipped)
                    .map((e) => e.exercises.map((x) => x.name).join(' + '))
                    .join(', ')}
                </span>
              </p>
            )}
          </div>

          {(s.cardio || s.notes || s.bodyweightKg) && (
            <div className="grid-2">
              {s.cardio && (
                <Card title="Cardio" icon={HeartPulse}>
                  <p className="small">
                    {CARDIO_LABEL[s.cardio.type] || s.cardio.type} · {s.cardio.minutes} min · {s.cardio.intensity}
                    {s.cardio.inclinePct ? ` · ${s.cardio.inclinePct}% incline` : ''}
                    {s.cardio.speedKmh ? ` · ${s.cardio.speedKmh} km/h` : ''}
                    {s.cardio.distanceKm ? ` · ${s.cardio.distanceKm} km` : ''}
                  </p>
                </Card>
              )}
              {(s.notes || s.bodyweightKg) && (
                <Card title="Notes" icon={StickyNote}>
                  {s.bodyweightKg && <p className="small">Bodyweight {round(kgToDisplay(s.bodyweightKg, u), 1)} {u}</p>}
                  {s.notes && <p className="small muted" style={{ whiteSpace: 'pre-wrap' }}>{s.notes}</p>}
                </Card>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="stack-lg">
          <p className="note">
            <strong>Editing history</strong>
            Changes apply only to this session. Your programme is not changed. Records and statistics for the affected exercises are recalculated when you save.
          </p>
          <Card>
            <div className="form-grid">
              <Input label="Name" value={edit.templateName} maxLength={80} onChange={(e) => setEdit({ ...edit, templateName: e.target.value })} />
              <Input label="Date" type="date" value={edit.dateKey} max={todayKey()} onChange={(e) => setEdit({ ...edit, dateKey: e.target.value })} />
              <NumberInput label="Duration" suffix="min" decimal={false} value={edit.durationMin} onChange={(v) => setEdit({ ...edit, durationMin: v })} />
              <NumberInput label="Bodyweight" suffix={u} value={edit.bodyweight} onChange={(v) => setEdit({ ...edit, bodyweight: v })} />
            </div>
            <Textarea label="Notes" rows={2} maxLength={1000} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
          </Card>
          {edit.entries.map((e, i) =>
            e.skipped && !e.sets.length ? null : (
            <Card key={i} tight>
              <EditEntry
                entry={e}
                u={u}
                onSwap={(slot) => setSwap({ entry: i, slot })}
                onChange={(fn) =>
                  setEdit((cur) => {
                    const next = structuredClone(cur);
                    fn(next.entries[i]);
                    return next;
                  })
                }
              />
            </Card>
            )
          )}
          <div className={styles.editBar}>
            <Button variant="ghost" onClick={() => setEdit(null)}>
              Discard changes
            </Button>
            <Button variant="primary" icon={Save} loading={saving} onClick={save}>
              Save changes
            </Button>
          </div>
        </div>
      )}

      <ExercisePicker
        open={!!swap && !!edit}
        onClose={() => setSwap(null)}
        onPick={changeExercise}
        max={1}
        title="Change exercise"
        confirmLabel="Use this exercise"
        exclude={swap && edit ? edit.entries[swap.entry].exercises.map((x) => String(x.exerciseId)) : undefined}
      />
      <ConfirmDialog
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        onConfirm={remove}
        danger
        title="Delete this workout?"
        message={`${s.templateName} on ${fmtDate(s.dateKey)} will be removed with its records and linked cardio. Records for these exercises are recalculated from your other sessions. This cannot be undone.`}
        confirmLabel="Delete workout"
      />
      <Modal
        open={!!dup}
        onClose={() => setDup(null)}
        title="Copy to another date"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDup(null)}>
              Cancel
            </Button>
            <Button variant="primary" icon={Copy} onClick={duplicate}>
              Copy workout
            </Button>
          </>
        }
      >
        <p className="small muted" style={{ marginBottom: 12 }}>
          Use this when you did the same session again and forgot to log it. Every set is copied as performed.
        </p>
        <Input label="Date" type="date" max={todayKey()} value={dup?.dateKey || ''} onChange={(e) => setDup({ dateKey: e.target.value })} />
      </Modal>
    </div>
  );
}
