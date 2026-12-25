'use client';
import { useState } from 'react';
import Link from 'next/link';
import { BedDouble, Moon, Watch, Check, HeartPulse } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { NumberInput, Rating, Toggle, Textarea, Input } from '@/components/ui/Form';
import { PageHeader, CardsSkeleton, ErrorState } from '@/components/ui/Feedback';
import { ProgressRing } from '@/components/ui/Motion';
import { useToast } from '@/components/ui/Toast';
import { ChartFrame, TrendChart, ColumnChart } from '@/components/charts/Charts';
import InsightList from '@/components/app/InsightList';
import ShareButton from '@/components/app/ShareButton';
import { useApi, invalidate } from '@/lib/client/useApi';
import { post, api } from '@/lib/client/api';
import { recoveryCard } from '@/lib/calc/shareCards';
import { isCheckIn } from '@/lib/calc/recovery';
import { MUSCLE_LABEL } from '@/lib/constants';
import { todayKey, fmtDate, rangeKeys } from '@/lib/dates';
import { fmtNumber } from '@/lib/units';
import { WEARABLE_PROVIDERS } from '@/lib/integrations/wearables';
import styles from './recovery.module.css';

const SCALES = [
  { key: 'sleepQuality', label: 'Sleep quality', low: 'Poor', high: 'Great' },
  { key: 'energy', label: 'Energy', low: 'Flat', high: 'High' },
  { key: 'soreness', label: 'Soreness', low: 'None', high: 'Very sore' },
  { key: 'fatigue', label: 'Fatigue', low: 'Fresh', high: 'Drained' },
  { key: 'stress', label: 'Stress', low: 'Calm', high: 'High' },
];
const fmtWhen = (date) => new Date(date).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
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
  const checkedIn = !!existing && isCheckIn(existing);
  const deviceSleep = existing?.device?.sleepHours;
  const saved = toForm(existing);
  const key = `${date}|${JSON.stringify(saved)}`;
  const [entry, setEntry] = useState({ key, date, loaded: saved, form: saved });
  const { form } = entry;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Switching the date loads that day's check-in. When new data arrives for the same day (a phone
  // syncs in the background), only the fields the athlete has not touched follow it.
  if (key !== entry.key) {
    const untouched = (k) => JSON.stringify(form[k]) === JSON.stringify(entry.loaded[k]);
    const merged = date === entry.date ? Object.fromEntries(Object.keys(saved).map((k) => [k, untouched(k) ? saved[k] : form[k]])) : saved;
    setEntry({ key, date, loaded: saved, form: merged });
  }
  const set = (k) => (v) => setEntry((e) => ({ ...e, form: { ...e.form, [k]: v } }));
  // Answers can arrive after the athlete has moved to another day; that day's form is left alone.
  const settle = (next) => setEntry((e) => (e.date === date ? { ...e, ...next(e) } : e));

  const save = async (e) => {
    e?.preventDefault();
    const h = form.sleepHours === '' ? null : Number(form.sleepHours);
    if (h != null && (!Number.isFinite(h) || h < 0 || h > 16)) return setError('Sleep must be between 0 and 16 hours.');
    if (date > todayKey()) return setError('The date cannot be in the future.');
    setError('');
    setBusy(true);
    try {
      const res = await post('/api/recovery', { dateKey: date, ...form, sleepHours: h }, { offline: true });
      if (res.item) settle(() => ({ loaded: toForm(res.item), form: toForm(res.item) }));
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
      settle((e) => ({ form: e.loaded }));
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
          <NumberInput
            label="Sleep"
            suffix="hours"
            value={form.sleepHours}
            onChange={set('sleepHours')}
            placeholder="7.5"
            hint={deviceSleep == null ? undefined : form.sleepHours === String(deviceSleep) ? 'From 666 Sync. Type over it if it is wrong.' : `666 Sync says ${deviceSleep} h. Leave this empty to use it.`}
          />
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
            {checkedIn ? 'Update check-in' : 'Save check-in'}
          </Button>
          {checkedIn && (
            <Button type="button" variant="ghost" onClick={clear} disabled={busy}>
              Remove
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}

// `today`: how today's number is described. `range`: the day's lowest and highest beside its average.
const DEVICE_STATS = [
  { key: 'sleepHours', label: 'Sleep', unit: 'h', digits: 1, today: 'last night' },
  { key: 'steps', label: 'Steps', today: 'today so far' },
  { key: 'hrAvg', label: 'Heart rate, average', unit: 'bpm', range: ['hrMin', 'hrMax'], today: 'today so far' },
  { key: 'restingHr', label: 'Resting heart rate', unit: 'bpm' },
  { key: 'hrvMs', label: 'Heart rate variability', unit: 'ms' },
  { key: 'totalKcal', label: 'Calories burned', unit: 'kcal', today: 'today so far' },
  { key: 'activeKcal', label: 'Active calories', unit: 'kcal', today: 'today so far' },
];

/** What a linked phone has not sent at all, so an empty spot on the page is explained. */
function notReceived(logs) {
  const has = (...keys) => logs.some((l) => keys.some((k) => l.device?.[k] != null));
  return [!has('sleepHours') && 'sleep', !has('steps') && 'steps', !has('hrAvg', 'restingHr') && 'heart rate', !has('totalKcal', 'activeKcal') && 'calories'].filter(Boolean);
}

/** What 666 Sync brought in, as recorded: no scores and no advice drawn from it. */
function DeviceCard({ logs }) {
  const days = logs.filter((l) => DEVICE_STATS.some((s) => l.device?.[s.key] != null)).map((l) => ({ dateKey: l.dateKey, ...l.device }));
  if (!days.length) return null;
  const today = todayKey();
  const stats = DEVICE_STATS.map((s) => ({ ...s, day: days.findLast((d) => d[s.key] != null) })).filter((s) => s.day);
  const steps = new Map(days.filter((d) => d.steps != null).map((d) => [d.dateKey, d.steps]));
  const first = [...steps.keys()][0];
  return (
    <Card title="From your phone and watch" icon={HeartPulse} tight className={styles.wear}>
      <div className={styles.device}>
        <div className={styles.deviceStats}>
          {stats.map((s) => (
            <div key={s.key} className="stat">
              <span className="stat-label">{s.label}</span>
              <span className="stat-value">
                {fmtNumber(s.day[s.key], s.digits || 0)}
                {s.unit && <small> {s.unit}</small>}
              </span>
              <span className="xs muted">
                {s.range && s.range.every((k) => s.day[k] != null) && `${s.day[s.range[0]]} to ${s.day[s.range[1]]}, `}
                {s.day.dateKey === today ? s.today || 'today' : fmtDate(s.day.dateKey)}
              </span>
            </div>
          ))}
        </div>
        {steps.size > 1 && (
          <ChartFrame
            title="Steps"
            caption="Each day, last 30 days."
            data={days}
            columns={[
              { key: 'dateKey', label: 'Date', format: (v) => fmtDate(v) },
              ...stats.map((s) => ({ key: s.key, label: s.unit ? `${s.label} (${s.unit})` : s.label, align: 'right', format: (v) => (v == null ? '—' : fmtNumber(v, s.digits || 0)) })),
            ]}
          >
            <ColumnChart data={rangeKeys(first, today).map((d) => ({ dateKey: d, steps: steps.get(d) ?? null }))} xKey="dateKey" series={[{ key: 'steps', label: 'Steps' }]} height={200} />
          </ChartFrame>
        )}
      </div>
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

      <DeviceCard logs={data.logs} />

      <Card title="Wearables" icon={Watch} tight className={styles.wear}>
        {data.sync?.syncedAt && notReceived(data.logs).length > 0 && (
          <p className={`small ${styles.missing}`}>
            Nothing has arrived for {new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(notReceived(data.logs))} in the last 30 days. Open 666 Sync on your phone: it lists what is allowed and what Health Connect has.
          </p>
        )}
        <p className="small">
          {data.sync?.linked
            ? `Health Connect is linked through the 666 Sync phone app. ${data.sync.syncedAt ? `Last sync ${fmtWhen(data.sync.syncedAt)}.` : 'Nothing has arrived yet: open 666 Sync on your phone.'} What you type in a check-in is never replaced.`
            : 'Many watches and bands share their data with Health Connect on Android. The 666 Sync phone app copies sleep, steps, heart rate and calories burned from there. The other sources are planned.'}{' '}
          <Link href="/settings?tab=data" className={styles.setup}>
            {data.sync?.linked ? 'Manage 666 Sync' : 'Set up 666 Sync'}
          </Link>
        </p>
        <ul className={styles.providers}>
          {WEARABLE_PROVIDERS.map((p) => (
            <li key={p.key}>
              <strong className="small">{p.label}</strong>
              <span className="xs muted">{p.metrics.join(', ')}</span>
              {p.key === 'health_connect' && data.sync?.linked ? <span className="badge badge-green">Connected</span> : <span className="badge">Not connected</span>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
