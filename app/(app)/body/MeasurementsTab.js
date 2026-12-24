'use client';
import { useState } from 'react';
import { Ruler, Pencil, Trash2, Plus } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button, IconButton } from '@/components/ui/Button';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { Input, NumberInput, Select, Textarea } from '@/components/ui/Form';
import { CardsSkeleton, ErrorState, EmptyState } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import { ChartFrame, TrendChart } from '@/components/charts/Charts';
import ShareButton from '@/components/app/ShareButton';
import { useUnits } from '@/components/app/ProfileContext';
import { useApi, invalidate } from '@/lib/client/useApi';
import { post, put, del } from '@/lib/client/api';
import { newClientId } from '@/lib/client/ids';
import { measurementsCard } from '@/lib/calc/shareCards';
import { MEASUREMENT_FIELDS, COMPOSITION_FIELDS } from '@/lib/constants';
import { kgToDisplay, displayToKg, round, fmtNumber } from '@/lib/units';
import { todayKey, fmtDate } from '@/lib/dates';
import styles from './body.module.css';

const ALL = [...MEASUREMENT_FIELDS.map((f) => ({ ...f, unit: 'cm' })), ...COMPOSITION_FIELDS];
const LIMITS = { cm: [5, 300], '%': [2, 70], kg: [1, 200] };
const hasAny = (m) => ALL.some((f) => m[f.key] != null);
const signed = (v, d = 1) => (v > 0 ? `+${fmtNumber(v, d)}` : fmtNumber(v, d));

function MeasureForm({ open, onClose, initial, units, onSaved }) {
  const toast = useToast();
  const toDisp = (f, v) => (v == null ? '' : String(f.unit === 'kg' ? round(kgToDisplay(v, units), 1) : v));
  const [date, setDate] = useState(initial?.dateKey || todayKey());
  const [vals, setVals] = useState(() => Object.fromEntries(ALL.map((f) => [f.key, toDisp(f, initial?.[f.key])])));
  const [notes, setNotes] = useState(initial?.notes || '');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setVals((s) => ({ ...s, [k]: v }));

  const save = async (e) => {
    e?.preventDefault();
    const out = {};
    const errs = {};
    for (const f of ALL) {
      const raw = vals[f.key];
      if (raw === '' || raw == null) {
        out[f.key] = null;
        continue;
      }
      const n = Number(raw);
      const v = f.unit === 'kg' ? displayToKg(n, units) : n;
      const [min, max] = LIMITS[f.unit];
      if (!Number.isFinite(v) || v < min || v > max) errs[f.key] = `Between ${f.unit === 'kg' ? round(kgToDisplay(min, units), 0) : min} and ${f.unit === 'kg' ? round(kgToDisplay(max, units), 0) : max}`;
      else out[f.key] = round(v, 2);
    }
    if (date > todayKey()) errs.date = 'The date cannot be in the future.';
    if (!Object.keys(errs).length && !ALL.some((f) => out[f.key] != null)) errs.form = 'Enter at least one measurement.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const body = { dateKey: date, notes, ...out };
      if (initial?._id) await put(`/api/body/measurements/${initial._id}`, body);
      else {
        const res = await post('/api/body/measurements', { clientId: newClientId(), ...body }, { offline: true });
        if (res.queued) toast.offline('Saved on this device. It will sync when you are online.');
      }
      toast.success('Measurements saved.');
      invalidate('/api/');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const field = (f) => (
    <NumberInput key={f.key} label={f.label} suffix={f.unit === 'kg' ? units : f.unit} value={vals[f.key]} onChange={set(f.key)} error={errors[f.key]} />
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={initial?._id ? `Edit ${fmtDate(initial.dateKey)}` : 'Add measurements'}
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
        <Input label="Date" type="date" value={date} max={todayKey()} onChange={(e) => setDate(e.target.value)} error={errors.date} />
        <p className="xs muted">Measure relaxed, at the same time of day, with the tape snug but not pressing in. Leave anything you did not measure blank.</p>
        <div className={styles.formGrid}>{MEASUREMENT_FIELDS.map((f) => field({ ...f, unit: 'cm' }))}</div>
        <details className={styles.details} open={COMPOSITION_FIELDS.some((f) => vals[f.key] !== '')}>
          <summary>Body composition (optional)</summary>
          <p className="xs muted">From a scan or smart scale. Home scales estimate these and can vary a lot from day to day.</p>
          <div className={styles.formGrid}>{COMPOSITION_FIELDS.map(field)}</div>
        </details>
        <Textarea label="Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
        {errors.form && <p className="small" style={{ color: 'var(--red)' }}>{errors.form}</p>}
      </form>
    </Modal>
  );
}

export default function MeasurementsTab() {
  const toast = useToast();
  const u = useUnits();
  const { data, error, loading, reload } = useApi('/api/body/measurements?limit=300');
  const [form, setForm] = useState(null);
  const [remove, setRemove] = useState(null);
  const [busy, setBusy] = useState(false);
  const [metric, setMetric] = useState('waist');

  if (loading) return <CardsSkeleton count={2} h={260} />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  const rows = (data.items || []).filter(hasAny);
  const asc = [...rows].reverse();
  const disp = (f, v) => (v == null ? null : f.unit === 'kg' ? round(kgToDisplay(v, u), 1) : round(v, 1));
  const unitOf = (f) => (f.unit === 'kg' ? u : f.unit);
  const tracked = ALL.filter((f) => rows.some((m) => m[f.key] != null));
  const metricField = tracked.find((f) => f.key === metric) || tracked[0];
  const series = metricField ? asc.filter((m) => m[metricField.key] != null).map((m) => ({ dateKey: m.dateKey, value: disp(metricField, m[metricField.key]) })) : [];

  const table = tracked.map((f) => {
    const vals = asc.filter((m) => m[f.key] != null);
    const latest = vals[vals.length - 1];
    const prev = vals[vals.length - 2];
    const first = vals[0];
    return {
      f,
      latest: disp(f, latest[f.key]),
      date: latest.dateKey,
      vsPrev: prev ? disp(f, latest[f.key] - prev[f.key]) : null,
      vsFirst: vals.length > 1 ? disp(f, latest[f.key] - first[f.key]) : null,
      firstDate: first.dateKey,
    };
  });

  const doRemove = async () => {
    setBusy(true);
    try {
      await del(`/api/body/measurements/${remove._id}`);
      toast.success('Entry deleted.');
      invalidate('/api/');
      setRemove(null);
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack-lg">
      <div className="between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <p className="small muted" style={{ maxWidth: '60ch' }}>
          Changes compare each measurement with the last time you took it and with the first.
        </p>
        <div className="row-wrap">
          <ShareButton card={measurementsCard({ rows: table.map((r) => ({ label: r.f.label, value: r.latest, unit: unitOf(r.f), change: r.vsFirst, dateKey: r.date })) })} />
          <Button variant="primary" icon={Plus} onClick={() => setForm({})}>
            Add measurements
          </Button>
        </div>
      </div>

      {!rows.length ? (
        <EmptyState icon={Ruler} title="No measurements yet" action={<Button onClick={() => setForm({})}>Take your first measurements</Button>}>
          Arms, chest, waist and thighs every 2–4 weeks show where size is coming from, which bodyweight alone cannot.
        </EmptyState>
      ) : (
        <>
          <Card title="Latest" tight>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Measurement</th>
                    <th style={{ textAlign: 'right' }}>Latest</th>
                    <th style={{ textAlign: 'right' }}>vs previous</th>
                    <th style={{ textAlign: 'right' }}>Since first</th>
                    <th style={{ textAlign: 'right' }}>Taken</th>
                  </tr>
                </thead>
                <tbody>
                  {table.map((r) => (
                    <tr key={r.f.key}>
                      <td>
                        <button type="button" className={styles.linkBtn} onClick={() => setMetric(r.f.key)} aria-pressed={metricField?.key === r.f.key}>
                          {r.f.label}
                        </button>
                      </td>
                      <td className="num">
                        {fmtNumber(r.latest, 1)} {unitOf(r.f)}
                      </td>
                      <td className="num">{r.vsPrev == null ? '—' : `${signed(r.vsPrev)} ${unitOf(r.f)}`}</td>
                      <td className="num">{r.vsFirst == null ? '—' : `${signed(r.vsFirst)} ${unitOf(r.f)}`}</td>
                      <td className="num">{fmtDate(r.date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {metricField && (
            <Card tight>
              <ChartFrame
                title={metricField.label}
                caption={`Every time you measured it, in ${unitOf(metricField)}.`}
                actions={
                  <Select
                    aria-label="Measurement to chart"
                    value={metricField.key}
                    onChange={(e) => setMetric(e.target.value)}
                    options={tracked.map((f) => ({ value: f.key, label: f.label }))}
                  />
                }
                data={series}
                columns={[
                  { key: 'dateKey', label: 'Date', format: (v) => fmtDate(v, { day: 'numeric', month: 'short', year: '2-digit' }) },
                  { key: 'value', label: unitOf(metricField), align: 'right' },
                ]}
                empty={<p className="small muted">No values yet.</p>}
              >
                <TrendChart data={series} series={[{ key: 'value', label: metricField.label, unit: unitOf(metricField), area: true }]} formatValue={(v) => fmtNumber(v, 1)} />
              </ChartFrame>
            </Card>
          )}

          <Card title="History" tight>
            <ul className={styles.entryList}>
              {rows.map((m) => (
                <li key={m._id}>
                  <span className={styles.entryDate}>{fmtDate(m.dateKey, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  <span className="small muted grow truncate">
                    {ALL.filter((f) => m[f.key] != null)
                      .map((f) => `${f.label} ${fmtNumber(disp(f, m[f.key]), 1)}`)
                      .join(' · ')}
                  </span>
                  <IconButton icon={Pencil} size="sm" label={`Edit ${fmtDate(m.dateKey)}`} onClick={() => setForm(m)} />
                  <IconButton icon={Trash2} size="sm" label={`Delete ${fmtDate(m.dateKey)}`} onClick={() => setRemove(m)} />
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      {form && <MeasureForm open onClose={() => setForm(null)} initial={form._id ? form : null} units={u} onSaved={reload} />}
      <ConfirmDialog
        open={!!remove}
        onClose={() => setRemove(null)}
        onConfirm={doRemove}
        loading={busy}
        danger
        title="Delete these measurements?"
        message={remove ? `Everything recorded on ${fmtDate(remove.dateKey)} will be removed${remove.weightKg != null ? ', including the bodyweight saved with it' : ''}. This cannot be undone.` : ''}
        confirmLabel="Delete"
      />
    </div>
  );
}
