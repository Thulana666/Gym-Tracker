'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { Plus, Copy, Trash2, RotateCcw, ChevronRight, Save, HeartPulse, CalendarRange, Pencil } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Form';
import { PageHeader, CardsSkeleton, ErrorState } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import { useApi, invalidate } from '@/lib/client/useApi';
import { put, post, del } from '@/lib/client/api';
import { programBody } from '@/lib/client/program';
import ShareButton from '@/components/app/ShareButton';
import { useProfile } from '@/components/app/ProfileContext';
import { weekPlanCard } from '@/lib/calc/shareCards';
import { estimateMinutes, plannedSets, exerciseCount, scheduleModes, modeName, describeWeek } from '@/lib/schedule';
import { WEEKDAYS, WEEKDAY_LABEL, MUSCLE_LABEL, MAX_MODES } from '@/lib/constants';
import { WeekEditor } from './WeekEditor';
import { ModeDialog } from './ModeDialog';
import { MODE_ICON } from './modeIcons';
import styles from './program.module.css';

export default function ProgramPage() {
  const router = useRouter();
  const toast = useToast();
  const { profile } = useProfile();
  const { data, error, loading, reload, mutate } = useApi('/api/program');
  const [weekEdits, setWeekEdits] = useState({}); // unsaved weeks by mode key
  const [savingSched, setSavingSched] = useState(false);
  const [modeConfirm, setModeConfirm] = useState(null);
  const [modeDialog, setModeDialog] = useState(null); // { mode } to edit, {} to add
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
  const modes = scheduleModes(program);
  const sched = { ...program.schedules, ...weekEdits };
  const mode = profile?.scheduleMode || 'university';
  const schedDirty = Object.keys(weekEdits).length > 0;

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
      setWeekEdits({});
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
      toast.success(`Switched to ${modeName(modes, m)} from today.`);
      setModeConfirm(null);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  // Saving or deleting a mode replaces its week on the server, so unsaved edits to it are done with.
  const changeMode = async (request, key, msg) => {
    setBusy(true);
    try {
      const res = await request();
      mutate({ ...data, program: res.program });
      if (key) setWeekEdits(({ [key]: _, ...rest }) => rest);
      invalidate('/api/');
      toast.success(msg);
      setModeDialog(null);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  const saveMode = (body) => {
    const key = modeDialog.mode?.key;
    const week = Object.fromEntries(WEEKDAYS.map((d) => [d, body.week[d] ? String(body.week[d]) : null]));
    return key
      ? changeMode(() => put(`/api/program/modes/${key}`, { ...body, week }), key, `Saved “${body.label}”.`)
      : changeMode(() => post('/api/program/modes', { ...body, week }), null, `Added “${body.label}”. Tap it when you want to switch to it.`);
  };
  const removeMode = () => {
    const { key, label } = modeDialog.mode;
    return changeMode(() => del(`/api/program/modes/${key}`), key, `Deleted “${label}”.`);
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
      setWeekEdits({});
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
  const scheduledAnywhere = (tid) => modes.some((m) => daysFor(tid, m.key).length > 0);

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
          <div className={styles.sectionHead}>
            <h2 className="section-title">Schedule mode</h2>
            <Button size="sm" variant="glass" icon={Plus} onClick={() => setModeDialog({})} disabled={modes.length >= MAX_MODES}>
              Add mode
            </Button>
          </div>
          <div className={styles.modes} role="radiogroup" aria-label="Schedule mode">
            {modes.map((m) => {
              const on = mode === m.key;
              const Icon = (MODE_ICON[m.icon] || MODE_ICON.calendar).icon;
              return (
                <div key={m.key} className={styles.modeItem}>
                  <button type="button" role="radio" aria-checked={on} className={`${styles.mode} ${on ? styles.modeOn : ''}`} onClick={() => !on && setModeConfirm(m.key)}>
                    {on && <motion.span layoutId="mode-pill" className={styles.modePill} transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
                    <Icon size={20} aria-hidden />
                    <span className={styles.modeText}>
                      <strong>{m.label}</strong>
                      <span className="xs muted">{describeWeek(sched[m.key])}</span>
                    </span>
                    {on && <span className="badge badge-orange">Active</span>}
                  </button>
                  <button type="button" className={styles.modeEdit} aria-label={`Edit ${modeName(modes, m.key, 'mode')}`} onClick={() => setModeDialog({ mode: m })}>
                    <Pencil size={16} aria-hidden />
                  </button>
                </div>
              );
            })}
          </div>
          <p className="xs muted" style={{ marginTop: 8 }}>
            The mode only changes when you switch it here. Past days keep the schedule that was active at the time, so history and missed-session counts stay accurate.
          </p>
        </section>

        <section>
          <div className={styles.sectionHead}>
            <h2 className="section-title">
              <CalendarRange size={18} aria-hidden style={{ display: 'inline', verticalAlign: '-3px' }} /> Weekly schedules
            </h2>
            {schedDirty && (
              <div className="row">
                <Button size="sm" variant="ghost" onClick={() => setWeekEdits({})}>
                  Discard
                </Button>
                <Button size="sm" variant="primary" icon={Save} loading={savingSched} onClick={saveSchedules}>
                  Save schedules
                </Button>
              </div>
            )}
          </div>
          {modes.map((m) => (
            <div key={m.key} className={styles.schedBlock}>
              <div className="between">
                <span className="eyebrow">
                  {m.label}
                  {mode === m.key ? ' · active' : ''}
                </span>
                {!weekEdits[m.key] && <ShareButton small what={modeName(modes, m.key, 'week')} card={weekPlanCard({ week: sched[m.key], templates: program.templates })} />}
              </div>
              <WeekEditor
                templates={program.templates}
                label={`the ${modeName(modes, m.key)}`}
                week={sched[m.key]}
                active={mode === m.key}
                onChange={(d, id) => setWeekEdits((cur) => ({ ...cur, [m.key]: { ...(cur[m.key] || program.schedules?.[m.key]), [d]: id } }))}
              />
            </div>
          ))}
        </section>

        <section>
          <div className={styles.sectionHead}>
            <h2 className="section-title">Sessions</h2>
            <Button size="sm" variant="glass" icon={Plus} onClick={() => setNewOpen(true)}>
              New session
            </Button>
          </div>
          <div className={styles.templates}>
            {program.templates.map((t) => {
              const on = modes.map((m) => [m.label, daysFor(t._id, m.key)]).filter(([, days]) => days.length);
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
                        {on.length ? on.map(([label, days]) => `${label}: ${days.map((d) => WEEKDAY_LABEL[d].slice(0, 3)).join(', ')}`).join(' · ') : 'Not on any schedule'}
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
        title={`Switch to ${modeName(modes, modeConfirm)}?`}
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
        message="Your sessions and the University and Vacation schedules go back to the original 666 Fitness split. Modes you added are kept, but their days with a session you made yourself become rest days. Logged workouts, records and custom exercises are not affected."
        confirmLabel="Restore default"
      />
      {modeDialog && (
        <ModeDialog
          key={modeDialog.mode?.key || 'new'}
          mode={modeDialog.mode}
          modes={modes}
          schedules={sched}
          templates={program.templates}
          activeKey={mode}
          busy={busy}
          onSave={saveMode}
          onDelete={removeMode}
          onClose={() => setModeDialog(null)}
        />
      )}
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
