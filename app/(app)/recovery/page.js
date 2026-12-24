'use client';
import { useState } from 'react';
import { BedDouble, Moon, Watch, Check } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { NumberInput, Rating, Toggle, Textarea, Input } from '@/components/ui/Form';
import { PageHeader, CardsSkeleton, ErrorState } from '@/components/ui/Feedback';
import { ProgressRing } from '@/components/ui/Motion';
import { useToast } from '@/components/ui/Toast';
import { ChartFrame, TrendChart } from '@/components/charts/Charts';
import InsightList from '@/components/app/InsightList';
import ShareButton from '@/components/app/ShareButton';
import { useApi, invalidate } from '@/lib/client/useApi';
import { post, api } from '@/lib/client/api';
import { recoveryCard } from '@/lib/calc/shareCards';
import { MUSCLE_LABEL } from '@/lib/constants';
import { todayKey, fmtDate } from '@/lib/dates';
import { WEARABLE_PROVIDERS } from '@/lib/integrations/wearables';
import styles from './recovery.module.css';

const SCALES = [
  { key: 'sleepQuality', label: 'Sleep quality', low: 'Poor', high: 'Great' },
  { key: 'energy', label: 'Energy', low: 'Flat', high: 'High' },
  { key: 'soreness', label: 'Soreness', low: 'None', high: 'Very sore' },
  { key: 'fatigue', label: 'Fatigue', low: 'Fresh', high: 'Drained' },
  { key: 'stress', label: 'Stress', low: 'Calm', high: 'High' },
];
const AREAS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'];

function toForm(log) {
  return {
    sleepHours: log?.sleepHours != null ? String(log.sleepHours) : '',
    sleepQuality: log?.sleepQuality ?? null,
    energy: log?.energy ?? null,
    soreness: log?.soreness ?? null,
    fatigue: log?.fatigue ?? null,
    stress: log?.stress ?? null,
    sorenessAreas: log?.sorenessAreas || [],
    restDay: !!log?.restDay,
    notes: log?.notes || '',
  };
}

function CheckIn({ data, date, setDate, onSaved }) {
  const toast = useToast();
  const existing = data.logs.find((l) => l.dateKey === date) || null;
  const [form, setForm] = useState(() => toForm(existing));
  const [loadedFor, setLoadedFor] = useState(`${date}|${existing?.updatedAt || ''}`);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Switching the date (or new server data) reloads that day's check-in into the form.
  const key = `${date}|${existing?.updatedAt || ''}`;
  if (key !== loadedFor) {
    setLoadedFor(key);
    setForm(toForm(existing));
  }
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async (e) => {
    e?.preventDefault();
    const h = form.sleepHours === '' ? null : Number(form.sleepHours);
    if (h != null && (!Number.isFinite(h) || h < 0 || h > 16)) return setError('Sleep must be between 0 and 16 hours.');
    if (date > todayKey()) return setError('The date cannot be in the future.');
    setError('');
    setBusy(true);
    try {
      const res = await post('/api/recovery', { dateKey: date, ...form, sleepHours: h }, { offline: true });
      toast[res.queued ? 'offline' : 'success'](res.queued ? 'Saved on this device. It will sync when you are online.' : 'Check-in saved.');
      invalidate('/api/');
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const clear = async () => {
    setBusy(true);
    try {
      await api(`/api/recovery?dateKey=${date}`, { method: 'DELETE' });
      toast.success('Check-in removed.');
      invalidate('/api/');
      onSaved();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={date === todayKey() ? "Today's check-in" : `Check-in for ${fmtDate(date)}`} icon={BedDouble}>
      <form onSubmit={save} className="stack">
        <div className="grid-2">
          <NumberInput label="Sleep" suffix="hours" value={form.sleepHours} onChange={set('sleepHours')} placeholder="7.5" />
          <Input label="Date" type="date" value={date} max={todayKey()} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
        <div className={styles.scales}>
          {SCALES.map((s) => (
            <Rating key={s.key} label={s.label} low={s.low} high={s.high} value={form[s.key]} onChange={set(s.key)} />
          ))}
        </div>
        {form.soreness >= 2 && (
          <div className="stack-sm">
            <span className="label">Where are you sore?</span>
            <div className="row-wrap">
              {AREAS.map((m) => {
                const on = form.sorenessAreas.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    className="chip chip-sm"
                    aria-pressed={on}
                    onClick={() => set('sorenessAreas')(on ? form.sorenessAreas.filter((x) => x !== m) : [...form.sorenessAreas, m])}
                  >
                    {MUSCLE_LABEL[m]}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <Toggle checked={form.restDay} onChange={set('restDay')} label="Rest day" description="Planned training skipped on purpose. It will not count as missed." />
        <Textarea label="Notes" rows={2} maxLength={500} value={form.notes} onChange={(e) => set('notes')(e.target.value)} />
        {error && <p className="small" style={{ color: 'var(--red)' }}>{error}</p>}
        <div className="row">
          <Button type="submit" variant="primary" icon={Check} loading={busy}>
            {existing ? 'Update check-in' : 'Save check-in'}
          </Button>
          {existing && (
            <Button type="button" variant="ghost" onClick={clear} disabled={busy}>
              Remove
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}

export default function RecoveryPage() {
  const [date, setDate] = useState(todayKey);
  const { data, error, loading, reload } = useApi('/api/recovery?days=30');
  const card = data && recoveryCard({ readiness: data.readiness, dateKey: data.readinessFrom, logs: data.logs, daysOff: data.trackedDays7 >= 7 ? data.restDays7 : 0, daysOffLabel: 'Days off in last 7' });
  const header = (
    <PageHeader
      eyebrow="Recovery"
      title="Recovery"
      subtitle="A quick daily check-in. These are observations from what you log, not a medical assessment."
      actions={card && <ShareButton card={card} />}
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

  const r = data.readiness;
  const trend = data.logs.map((l) => ({ dateKey: l.dateKey, sleep: l.sleepHours ?? null, readiness: l.readiness }));
  const obs = data.observations.map((o) => ({ kind: o.tone === 'attention' ? 'recommendation' : 'measured', title: o.tone === 'attention' ? 'Worth a look' : 'Noted', text: o.text }));
  const muscles = [...data.muscles].sort((a, b) => (a.daysAgo ?? 99) - (b.daysAgo ?? 99));

  return (
    <div className="page">
      {header}
      <div className={styles.layout}>
        <CheckIn data={data} date={date} setDate={setDate} onSaved={reload} />

        <div className="stack-lg">
          <Card title="Readiness" tight>
            <div className={styles.ready}>
              <ProgressRing value={r?.score ?? 0} size={112} stroke={9}>
                <span className={styles.readyNum}>{r?.score ?? '—'}</span>
              </ProgressRing>
              <div className="stack-sm">
                <span className="badge badge-amber">Estimate</span>
                <strong>{r ? r.label : 'No check-in yet'}</strong>
                <p className="xs muted">
                  {r
                    ? `From your ${data.readinessFrom === todayKey() ? 'check-in today' : `check-in on ${fmtDate(data.readinessFrom)}`}: sleep, soreness, fatigue, energy and stress. How you feel once warmed up matters more.`
                    : 'Log sleep and how you feel to see a readiness estimate.'}
                </p>
              </div>
            </div>
          </Card>

          <Card title="This week" tight>
            <div className={styles.weekStats}>
              <div className="stat">
                <span className="stat-label">Days without training</span>
                <span className="stat-value">{data.restDays7}</span>
                <span className="xs muted">{data.trackedDays7 >= 7 ? 'in the last 7 days' : `in the ${data.trackedDays7} day${data.trackedDays7 === 1 ? '' : 's'} since you started`}</span>
              </div>
            </div>
            {obs.length > 0 ? <InsightList items={obs} columns={1} /> : <p className="small muted">Nothing stands out from your recent check-ins.</p>}
          </Card>
        </div>
      </div>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <Card tight>
          <ChartFrame
            title="Sleep"
            caption="Hours logged each night, last 30 days."
            data={trend.filter((t) => t.sleep != null)}
            columns={[
              { key: 'dateKey', label: 'Date', format: (v) => fmtDate(v) },
              { key: 'sleep', label: 'Hours', align: 'right' },
            ]}
            empty={<p className="small muted" style={{ padding: '32px 0', textAlign: 'center' }}>No sleep logged yet.</p>}
          >
            <TrendChart data={trend} series={[{ key: 'sleep', label: 'Sleep', unit: 'h', area: true }]} yDomain={[0, 12]} refLines={[{ label: '7 h', value: 7, display: '' }]} />
          </ChartFrame>
        </Card>
        <Card title="Time since last trained" icon={Moon} tight>
          <p className="xs muted" style={{ marginBottom: 10 }}>
            Days since each muscle was last the main target of a working set. This is a log, not a measure of how recovered a muscle is.
          </p>
          <ul className={styles.muscles}>
            {muscles.map((m) => (
              <li key={m.muscle}>
                <span>{MUSCLE_LABEL[m.muscle]}</span>
                <span className="xs muted">{m.daysAgo == null ? 'Not in the last 3 weeks' : m.daysAgo === 0 ? 'Today' : m.daysAgo === 1 ? 'Yesterday' : `${m.daysAgo} days ago`}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Wearables" icon={Watch} tight className={styles.wear}>
        <p className="small">
          No wearable is connected. Check-ins are entered by hand. The app is set up to take sleep, resting heart rate and HRV from a wearable once an integration is added; supported sources are
          listed below so you can see what is planned.
        </p>
        <ul className={styles.providers}>
          {WEARABLE_PROVIDERS.map((p) => (
            <li key={p.key}>
              <strong className="small">{p.label}</strong>
              <span className="xs muted">{p.metrics.join(', ')}</span>
              <span className="badge">Not connected</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
