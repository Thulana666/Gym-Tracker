'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { GraduationCap, Sun, Plus, Copy, Trash2, RotateCcw, ChevronRight, Save, HeartPulse, CalendarRange } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Form';
import { PageHeader, CardsSkeleton, ErrorState } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import { useApi, invalidate } from '@/lib/client/useApi';
import { put, post } from '@/lib/client/api';
import { programBody } from '@/lib/client/program';
import { useProfile } from '@/components/app/ProfileContext';
import { estimateMinutes, plannedSets, exerciseCount } from '@/lib/schedule';
import { WEEKDAYS, WEEKDAY_LABEL, MUSCLE_LABEL } from '@/lib/constants';
import styles from './program.module.css';

const MODES = [
  { key: 'university', label: 'University', icon: GraduationCap, blurb: 'Five sessions, weekends off.' },
  { key: 'vacation', label: 'Vacation', icon: Sun, blurb: 'Six sessions, Friday off.' },
];

function ScheduleEditor({ program, mode, schedule, onChange, active }) {
  const tplName = (id) => program.templates.find((t) => String(t._id) === String(id))?.name;
  return (
    <div className={`${styles.week} ${active ? styles.weekActive : ''}`}>
      {WEEKDAYS.map((d) => {
        const id = schedule?.[d] ? String(schedule[d]) : '';
        return (
          <label key={d} className={`${styles.day} ${id ? '' : styles.rest}`}>
            <span className={styles.dayName}>{WEEKDAY_LABEL[d].slice(0, 3)}</span>
            <select
              className={styles.daySelect}
              value={id}
              aria-label={`${WEEKDAY_LABEL[d]} in the ${mode} schedule`}
              onChange={(e) => onChange(d, e.target.value || null)}
            >
              <option value="">Rest</option>
              {program.templates.map((t) => (
                <option key={t._id} value={String(t._id)}>
                  {t.name}
                </option>
              ))}
            </select>
            <span className={styles.dayValue}>{id ? tplName(id) : 'Rest'}</span>
          </label>
        );
      })}
    </div>
  );
}

export default function ProgramPage() {
  const router = useRouter();
  const toast = useToast();
  const { profile } = useProfile();
  const { data, error, loading, reload, mutate } = useApi('/api/program');
  const [schedules, setSchedules] = useState(null); // local edits
  const [savingSched, setSavingSched] = useState(false);
  const [modeConfirm, setModeConfirm] = useState(null);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [delTpl, setDelTpl] = useState(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (loading)
    return (
      <div className="page">
        <PageHeader eyebrow="Plan" title="My Program" />
        <CardsSkeleton count={4} />
      </div>
    );
  if (error && !data)
    return (
      <div className="page">
        <PageHeader eyebrow="Plan" title="My Program" />
        <ErrorState error={error} onRetry={reload} />
      </div>
    );

  const program = data.program;
  const sched = schedules || program.schedules;
  const mode = profile?.scheduleMode || 'university';
  const schedDirty = !!schedules;

  const savePrograms = async (next, msg) => {
    const res = await put('/api/program', programBody(next));
    mutate({ ...data, program: res.program });
    invalidate('/api/dashboard');
    invalidate('/api/workouts/prefill');
    if (msg) toast.success(msg);
    return res.program;
  };

  const saveSchedules = async () => {
    setSavingSched(true);
    try {
      await savePrograms({ ...program, schedules: sched }, 'Schedules saved.');
      setSchedules(null);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSavingSched(false);
    }
  };

  const switchMode = async (m) => {
    setBusy(true);
    try {
      await put('/api/program/mode', { mode: m });
      invalidate('/api/');
      toast.success(`Switched to the ${m === 'vacation' ? 'Vacation' : 'University'} schedule from today.`);
      setModeConfirm(null);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const createTemplate = async () => {
    const name = newName.trim();
    if (!name) return toast.error('Give the session a name.');
    setBusy(true);
    try {
      const next = await savePrograms({
        ...program,
        schedules: sched,
        templates: [...program.templates, { name, focus: [], notes: '', cardio: { required: false, minMinutes: 0, maxMinutes: 0, defaultType: 'treadmill' }, blocks: [] }],
      });
      setNewOpen(false);
      setNewName('');
      router.push(`/program/${next.templates[next.templates.length - 1]._id}`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const duplicateTemplate = async (t) => {
    try {
      const copy = structuredClone(t);
      delete copy._id;
      delete copy.key;
      copy.name = `${t.name} (copy)`.slice(0, 80);
      copy.blocks = copy.blocks.map(({ _id, ...b }) => b);
      await savePrograms({ ...program, schedules: sched, templates: [...program.templates, copy] }, `Created “${copy.name}”.`);
    } catch (e) {
      toast.error(e.message);
    }
  };

  const deleteTemplate = async () => {
    const t = delTpl;
    setBusy(true);
    try {
      await savePrograms({ ...program, schedules: sched, templates: program.templates.filter((x) => x._id !== t._id) }, `Deleted “${t.name}”. Logged workouts are unchanged.`);
      setDelTpl(null);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const resetProgram = async () => {
    setBusy(true);
    try {
      const res = await post('/api/program/reset');
      mutate({ ...data, program: res.program });
      setSchedules(null);
      invalidate('/api/');
      toast.success('Default programme restored. Your logged workouts are unchanged.');
      setResetOpen(false);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const daysFor = (tid, m) => WEEKDAYS.filter((d) => String(sched?.[m]?.[d] || '') === String(tid));
  const scheduledAnywhere = (tid) => daysFor(tid, 'university').length + daysFor(tid, 'vacation').length > 0;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Plan"
        title="My Program"
        subtitle={program.name}
        actions={
          <Button variant="ghost" icon={RotateCcw} onClick={() => setResetOpen(true)}>
            Restore default
          </Button>
        }
      />

      <div className="stack-lg">
        <section>
          <h2 className="section-title">Schedule mode</h2>
          <div className={styles.modes} role="radiogroup" aria-label="Schedule mode">
            {MODES.map((m) => {
              const on = mode === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`${styles.mode} ${on ? styles.modeOn : ''}`}
                  onClick={() => !on && setModeConfirm(m.key)}
                >
                  {on && <motion.span layoutId="mode-pill" className={styles.modePill} transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
                  <m.icon size={20} aria-hidden />
                  <span className={styles.modeText}>
                    <strong>{m.label}</strong>
                    <span className="xs muted">{m.blurb}</span>
                  </span>
                  {on && <span className="badge badge-orange">Active</span>}
                </button>
              );
            })}
          </div>
          <p className="xs muted" style={{ marginTop: 8 }}>
            The mode only changes when you switch it here. Past days keep the schedule that was active at the time, so history and missed-session counts stay accurate.
          </p>
        </section>

        <section>
          <div className="between">
            <h2 className="section-title">
              <CalendarRange size={18} aria-hidden style={{ verticalAlign: '-3px' }} /> Weekly schedules
            </h2>
            {schedDirty && (
              <div className="row">
                <Button size="sm" variant="ghost" onClick={() => setSchedules(null)}>
                  Discard
                </Button>
                <Button size="sm" variant="primary" icon={Save} loading={savingSched} onClick={saveSchedules}>
                  Save schedules
                </Button>
              </div>
            )}
          </div>
          {MODES.map((m) => (
            <div key={m.key} className={styles.schedBlock}>
              <span className="eyebrow">
                {m.label}
                {mode === m.key ? ' · active' : ''}
              </span>
              <ScheduleEditor
                program={program}
                mode={m.label}
                schedule={sched?.[m.key]}
                active={mode === m.key}
                onChange={(d, id) =>
                  setSchedules((cur) => {
                    const base = structuredClone(cur || program.schedules);
                    base[m.key] = { ...base[m.key], [d]: id };
                    return base;
                  })
                }
              />
            </div>
          ))}
        </section>

        <section>
          <div className="between">
            <h2 className="section-title">Sessions</h2>
            <Button size="sm" variant="glass" icon={Plus} onClick={() => setNewOpen(true)}>
              New session
            </Button>
          </div>
          <div className={styles.templates}>
            {program.templates.map((t) => {
              const uni = daysFor(t._id, 'university');
              const vac = daysFor(t._id, 'vacation');
              const muscles = [...new Set(t.blocks.flatMap((b) => b.slots.map((s) => data.exercises.find((e) => String(e._id) === String(s.options[s.selected || 0]))?.primary)).filter(Boolean))];
              return (
                <Card key={t._id} className={styles.tpl}>
                  <Link href={`/program/${t._id}`} className={styles.tplMain}>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <h3 className={styles.tplName}>{t.name}</h3>
                      <p className="xs muted">
                        {exerciseCount(t)} exercises · {plannedSets(t)} sets · ~{estimateMinutes(t)} min
                        {t.cardio?.required ? ` · cardio ${t.cardio.minMinutes}–${t.cardio.maxMinutes} min` : ''}
                      </p>
                      <div className={styles.chips}>
                        {muscles.slice(0, 6).map((m) => (
                          <span key={m} className="chip chip-sm">
                            {MUSCLE_LABEL[m]}
                          </span>
                        ))}
                      </div>
                      <p className="xs faint" style={{ marginTop: 8 }}>
                        {uni.length ? `University: ${uni.map((d) => WEEKDAY_LABEL[d].slice(0, 3)).join(', ')}` : 'Not in University'}
                        {' · '}
                        {vac.length ? `Vacation: ${vac.map((d) => WEEKDAY_LABEL[d].slice(0, 3)).join(', ')}` : 'Not in Vacation'}
                      </p>
                    </div>
                    <ChevronRight size={18} className="faint" aria-hidden />
                  </Link>
                  <div className={styles.tplActions}>
                    {t.cardio?.required && <HeartPulse size={15} className={styles.cardioIcon} aria-label="Includes cardio" />}
                    <Button size="sm" variant="ghost" icon={Copy} onClick={() => duplicateTemplate(t)}>
                      Duplicate
                    </Button>
                    <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setDelTpl(t)} disabled={program.templates.length <= 1}>
                      Delete
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={!!modeConfirm}
        onClose={() => setModeConfirm(null)}
        onConfirm={() => switchMode(modeConfirm)}
        loading={busy}
        title={`Switch to the ${modeConfirm === 'vacation' ? 'Vacation' : 'University'} schedule?`}
        message="From today, planned sessions follow this schedule. Earlier days keep the schedule they had."
        confirmLabel="Switch schedule"
      />
      <ConfirmDialog
        open={!!delTpl}
        onClose={() => setDelTpl(null)}
        onConfirm={deleteTemplate}
        loading={busy}
        danger
        title={`Delete “${delTpl?.name}”?`}
        message={
          delTpl && scheduledAnywhere(delTpl._id)
            ? 'It is on your weekly schedule; those days become rest days. Workouts you already logged are kept as they are.'
            : 'Workouts you already logged with this session are kept as they are.'
        }
        confirmLabel="Delete session"
      />
      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={resetProgram}
        loading={busy}
        danger
        title="Restore the default programme?"
        message="Your sessions and both weekly schedules are replaced with the original 666 Fitness split. Logged workouts, records and custom exercises are not affected."
        confirmLabel="Restore default"
      />
      <Modal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="New session"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setNewOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={busy} onClick={createTemplate}>
              Create and add exercises
            </Button>
          </>
        }
      >
        <Input label="Name" placeholder="e.g. Arms + Calves" maxLength={80} value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus />
      </Modal>
    </div>
  );
}
