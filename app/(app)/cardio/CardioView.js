'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { HeartPulse, Plus, Pencil, Trash2, Dumbbell } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button, IconButton } from '@/components/ui/Button';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { Input, NumberInput, Select, Segmented, Textarea } from '@/components/ui/Form';
import { PageHeader, CardsSkeleton, ErrorState, EmptyState, Stat } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import { ChartFrame, ColumnChart } from '@/components/charts/Charts';
import ShareButton from '@/components/app/ShareButton';
import { useApi, invalidate } from '@/lib/client/useApi';
import { post, put, del } from '@/lib/client/api';
import { newClientId } from '@/lib/client/ids';
import { cardioCard, cardioSessionCard } from '@/lib/calc/shareCards';
import { CARDIO_TYPES, CARDIO_LABEL } from '@/lib/constants';
import { todayKey, fmtDate, startOfWeek } from '@/lib/dates';
import { fmtNumber } from '@/lib/units';
import styles from './cardio.module.css';

const FIELDS = [
  { key: 'minutes', label: 'Duration', suffix: 'min', min: 1, max: 600, required: true },
  { key: 'distanceKm', label: 'Distance', suffix: 'km', min: 0, max: 300 },
  { key: 'speedKmh', label: 'Speed', suffix: 'km/h', min: 0, max: 60 },
  { key: 'inclinePct', label: 'Incline', suffix: '%', min: 0, max: 40 },
  { key: 'avgHr', label: 'Average heart rate', suffix: 'bpm', min: 30, max: 230 },
  { key: 'maxHr', label: 'Max heart rate', suffix: 'bpm', min: 30, max: 240 },
  { key: 'calories', label: 'Calories (machine)', suffix: 'kcal', min: 0, max: 5000 },
];

function CardioForm({ initial, onClose, onSaved }) {
  const toast = useToast();
  const [type, setType] = useState(initial?.type || 'incline_walk');
  const [date, setDate] = useState(initial?.dateKey || todayKey());
  const [intensity, setIntensity] = useState(initial?.intensity || 'moderate');
  const [notes, setNotes] = useState(initial?.notes || '');
  const [vals, setVals] = useState(() => Object.fromEntries(FIELDS.map((f) => [f.key, initial?.[f.key] != null ? String(initial[f.key]) : ''])));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const save = async (e) => {
    e?.preventDefault();
    const errs = {};
    const out = {};
    for (const f of FIELDS) {
      const raw = vals[f.key];
      if (raw === '') {
        if (f.required) errs[f.key] = 'Required';
        out[f.key] = null;
        continue;
      }
      const n = Number(raw);
      if (!Number.isFinite(n) || n < f.min || n > f.max) errs[f.key] = `Between ${f.min} and ${f.max}`;
      else out[f.key] = n;
    }
    if (out.avgHr && out.maxHr && out.maxHr < out.avgHr) errs.maxHr = 'Lower than the average';
    if (date > todayKey()) errs.date = 'The date cannot be in the future.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    // Fill speed from distance and time when only those were entered.
    if (out.speedKmh == null && out.distanceKm && out.minutes) out.speedKmh = Math.round((out.distanceKm / (out.minutes / 60)) * 10) / 10;
    setBusy(true);
    try {
      const body = { dateKey: date, type, intensity, notes, ...out };
      if (initial?._id) await put(`/api/cardio/${initial._id}`, body);
      else {
        const res = await post('/api/cardio', { clientId: newClientId(), ...body }, { offline: true });
        if (res.queued) toast.offline('Saved on this device. It will sync when you are online.');
      }
      toast.success('Cardio saved.');
      invalidate('/api/');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={initial?._id ? 'Edit cardio' : 'Log cardio'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form onSubmit={save} className="stack">
        <div className="grid-2">
          <Select label="Type" value={type} onChange={(e) => setType(e.target.value)} options={CARDIO_TYPES.map((c) => ({ value: c.key, label: c.label }))} />
          <Input label="Date" type="date" value={date} max={todayKey()} onChange={(e) => setDate(e.target.value)} error={errors.date} />
        </div>
        <div className={styles.formGrid}>
          {FIELDS.map((f) => (
            <NumberInput
              key={f.key}
              label={f.label}
              suffix={f.suffix}
              value={vals[f.key]}
              onChange={(v) => setVals((s) => ({ ...s, [f.key]: v }))}
              error={errors[f.key]}
              decimal={!['minutes', 'avgHr', 'maxHr', 'calories'].includes(f.key)}
            />
          ))}
        </div>
        <div className="stack-sm">
          <span className="label">Intensity</span>
          <Segmented
            block
            ariaLabel="Intensity"
            value={intensity}
            onChange={setIntensity}
            options={[
              { value: 'low', label: 'Easy' },
              { value: 'moderate', label: 'Moderate' },
              { value: 'high', label: 'Hard' },
            ]}
          />
        </div>
        <Textarea label="Notes" rows={2} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <p className="xs muted">Machine calorie readouts are rough estimates and often read high. Leave blank fields you did not track.</p>
      </form>
    </Modal>
  );
}

export default function CardioView() {
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const { data, error, loading, reload } = useApi('/api/cardio');
  const [form, setForm] = useState(() => (params.get('new') ? {} : null));
  const [remove, setRemove] = useState(null);
  const [busy, setBusy] = useState(false);

  const closeForm = () => {
    setForm(null);
    if (params.get('new')) router.replace('/cardio', { scroll: false });
  };
  const doRemove = async () => {
    setBusy(true);
    try {
      await del(`/api/cardio/${remove._id}`);
      toast.success('Cardio deleted.');
      invalidate('/api/');
      setRemove(null);
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <PageHeader
      eyebrow="Conditioning"
      title="Cardio"
      subtitle="Sessions from your workouts and anything you log here, with the planned cardio days alongside."
      actions={
        <>
          <ShareButton card={cardioCard({ weeks: data?.weeks?.slice(-12), today: todayKey() })} />
          <Button variant="primary" icon={Plus} onClick={() => setForm({})}>
            Log cardio
          </Button>
        </>
      }
    />
  );

  if (loading)
    return (
      <div className="page">
        {header}
        <CardsSkeleton count={3} />
      </div>
    );
  if (error && !data)
    return (
      <div className="page">
        {header}
        <ErrorState error={error} onRetry={reload} />
      </div>
    );

  const items = data.items || [];
  const weeks = (data.weeks || []).slice(-12);
  const thisWeek = weeks.find((w) => w.period === startOfWeek(todayKey())) || { minutes: 0, sessions: 0, plannedDays: 0, doneDays: 0 };
  const total12 = weeks.reduce((a, w) => a + w.minutes, 0);
  const byType = Object.entries(items.reduce((acc, i) => ((acc[i.type] = (acc[i.type] || 0) + (i.minutes || 0)), acc), {})).sort((a, b) => b[1] - a[1]);

  return (
    <div className="page">
      {header}
      <div className="stack-lg">
        <div className={styles.stats}>
          <Stat label="This week" value={thisWeek.minutes} unit="min" sub={`${thisWeek.sessions} session${thisWeek.sessions === 1 ? '' : 's'}`} />
          <Stat
            label="Planned cardio days"
            value={thisWeek.plannedDays ? `${thisWeek.doneDays}/${thisWeek.plannedDays}` : '—'}
            sub={thisWeek.plannedDays ? 'done so far this week' : 'None due yet this week'}
          />
          <Stat label="Last 12 weeks" value={fmtNumber(total12)} unit="min" sub={`${fmtNumber(total12 / Math.max(1, weeks.length), 0)} min per week`} />
          <Stat label="Most done" value={byType[0] ? CARDIO_LABEL[byType[0][0]] : '—'} sub={byType[0] ? `${fmtNumber(byType[0][1])} min` : undefined} />
        </div>

        {!items.length ? (
          <EmptyState icon={HeartPulse} title="No cardio logged yet" action={<Button onClick={() => setForm({})}>Log a session</Button>}>
            Cardio you add when finishing a workout shows here too. Your programme plans 10–20 minutes on cardio days.
          </EmptyState>
        ) : (
          <>
            <Card tight>
              <ChartFrame
                title="Minutes per week"
                caption="All cardio, including sessions logged with a workout."
                data={weeks}
                columns={[
                  { key: 'period', label: 'Week of', format: (v) => fmtDate(v) },
                  { key: 'minutes', label: 'Minutes', align: 'right' },
                  { key: 'sessions', label: 'Sessions', align: 'right' },
                  { key: 'doneDays', label: 'Planned days done', align: 'right', format: (v, r) => (r.plannedDays ? `${v}/${r.plannedDays}` : '—') },
                ]}
              >
                <ColumnChart data={weeks} xKey="period" formatX={(v) => fmtDate(v)} series={[{ key: 'minutes', label: 'Minutes', unit: 'min' }]} />
              </ChartFrame>
            </Card>

            <Card title="Sessions" tight>
              <ul className={styles.list}>
                {items.map((c) => (
                  <li key={c._id}>
                    <span className={styles.date}>
                      <b>{fmtDate(c.dateKey, { day: 'numeric' })}</b>
                      {fmtDate(c.dateKey, { month: 'short' })}
                    </span>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <strong className="small">
                        {CARDIO_LABEL[c.type]} · {c.minutes} min
                      </strong>
                      <p className="xs muted">
                        {[
                          c.distanceKm != null && `${fmtNumber(c.distanceKm, 2)} km`,
                          c.speedKmh != null && `${fmtNumber(c.speedKmh, 1)} km/h`,
                          c.inclinePct != null && `${fmtNumber(c.inclinePct, 1)}% incline`,
                          c.avgHr != null && `avg ${c.avgHr} bpm`,
                          c.calories != null && `${c.calories} kcal (machine)`,
                          { low: 'Easy', moderate: 'Moderate', high: 'Hard' }[c.intensity],
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      {c.notes && <p className="xs faint">{c.notes}</p>}
                    </div>
                    {c.sessionId ? (
                      <Link href={`/workout/${c.sessionId}`} className="btn btn-ghost btn-sm" title="Logged with a workout. Edit it there.">
                        <Dumbbell size={14} aria-hidden /> Workout
                      </Link>
                    ) : (
                      <>
                        <ShareButton small card={cardioSessionCard(c)} />
                        <IconButton icon={Pencil} size="sm" label={`Edit cardio on ${fmtDate(c.dateKey)}`} onClick={() => setForm(c)} />
                        <IconButton icon={Trash2} size="sm" label={`Delete cardio on ${fmtDate(c.dateKey)}`} onClick={() => setRemove(c)} />
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          </>
        )}
      </div>

      {form && <CardioForm initial={form._id ? form : null} onClose={closeForm} onSaved={reload} />}
      <ConfirmDialog
        open={!!remove}
        onClose={() => setRemove(null)}
        onConfirm={doRemove}
        loading={busy}
        danger
        title="Delete this cardio session?"
        message={remove ? `${CARDIO_LABEL[remove.type]}, ${remove.minutes} min on ${fmtDate(remove.dateKey)}. This cannot be undone.` : ''}
        confirmLabel="Delete"
      />
    </div>
  );
}
