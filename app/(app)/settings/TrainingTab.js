'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Save } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { NumberInput, Segmented, Toggle } from '@/components/ui/Form';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/components/app/ProfileContext';
import { invalidate } from '@/lib/client/useApi';
import { fmtClock } from '@/lib/dates';
import styles from './settings.module.css';

const RANGES = [
  { key: 'compound', label: 'Compound lifts', hint: 'Presses, rows, squats, hinges' },
  { key: 'isolation', label: 'Isolation lifts', hint: 'Curls, raises, extensions, flyes' },
  { key: 'calves', label: 'Calves', hint: 'Standing and seated raises' },
];
const RESTS = [
  { key: 'compound', label: 'After compound sets' },
  { key: 'isolation', label: 'After isolation sets' },
  { key: 'superset', label: 'After a superset round' },
];

function fromProfile(p) {
  const r = p.repRanges || {};
  const d = p.restDefaults || {};
  return {
    ...Object.fromEntries(RANGES.flatMap(({ key }) => [[`${key}Min`, String(r[key]?.min ?? '')], [`${key}Max`, String(r[key]?.max ?? '')]])),
    ...Object.fromEntries(RESTS.map(({ key }) => [`rest_${key}`, String(d[key] ?? '')])),
    targetRir: String(p.intensity?.targetRir ?? 2),
  };
}

export default function TrainingTab() {
  const toast = useToast();
  const { profile, update } = useProfile();
  const [form, setForm] = useState(() => fromProfile(profile));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const base = fromProfile(profile);
  const dirty = Object.keys(base).some((k) => base[k] !== form[k]);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  // Single-choice settings save straight away.
  const quick = async (patch, msg) => {
    try {
      await update(patch);
      invalidate('/api');
      if (msg) toast.success(msg);
    } catch (e) {
      toast.error(e.message);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    const errs = {};
    const n = (k, min, max) => {
      const v = Number(form[k]);
      if (form[k] === '' || !Number.isInteger(v) || v < min || v > max) errs[k] = `Whole number ${min}–${max}`;
      return v;
    };
    const repRanges = {};
    for (const { key } of RANGES) {
      const min = n(`${key}Min`, 1, 100);
      const max = n(`${key}Max`, 1, 100);
      if (!errs[`${key}Min`] && !errs[`${key}Max`] && min > max) errs[`${key}Max`] = 'Must be at least the minimum';
      repRanges[key] = { min, max };
    }
    const restDefaults = Object.fromEntries(RESTS.map(({ key }) => [key, n(`rest_${key}`, 0, 900)]));
    const rir = Number(form.targetRir);
    if (form.targetRir === '' || !Number.isFinite(rir) || rir < 0 || rir > 5) errs.targetRir = 'Between 0 and 5';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await update({ repRanges, restDefaults, intensity: { targetRir: rir, trackRpe: !!profile.intensity?.trackRpe } });
      invalidate('/api/workouts/prefill');
      invalidate('/api/progress');
      toast.success('Training settings saved.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="stack-lg" onSubmit={save} noValidate>
      <Card title="Units">
        <div className="stack-sm">
          <Segmented
            ariaLabel="Weight unit"
            value={profile.units || 'kg'}
            onChange={(v) => v !== profile.units && quick({ units: v }, v === 'lb' ? 'Showing pounds.' : 'Showing kilograms.')}
            options={[
              { value: 'kg', label: 'Kilograms (kg)' },
              { value: 'lb', label: 'Pounds (lb)' },
            ]}
          />
          <p className="xs muted">Everything is stored in kilograms and converted for display, so switching never changes your history.</p>
        </div>
      </Card>

      <Card title="Default rep ranges">
        <p className="xs muted" style={{ marginBottom: 12 }}>
          Used when you add an exercise to a workout or programme without its own range. Double progression suggests more weight once every working set reaches the top of the range.
        </p>
        <div className={styles.rangeRows}>
          {RANGES.map((r) => (
            <div key={r.key} className={styles.rangeRow}>
              <div>
                <span className="small">{r.label}</span>
                <span className="xs faint" style={{ display: 'block' }}>
                  {r.hint}
                </span>
              </div>
              <NumberInput aria-label={`${r.label} minimum reps`} value={form[`${r.key}Min`]} onChange={set(`${r.key}Min`)} decimal={false} error={errors[`${r.key}Min`]} />
              <span className="muted" aria-hidden>
                –
              </span>
              <NumberInput aria-label={`${r.label} maximum reps`} value={form[`${r.key}Max`]} onChange={set(`${r.key}Max`)} decimal={false} error={errors[`${r.key}Max`]} suffix="reps" />
            </div>
          ))}
        </div>
      </Card>

      <Card title="Rest timer defaults">
        <div className={styles.grid3}>
          {RESTS.map((r) => (
            <NumberInput
              key={r.key}
              label={r.label}
              suffix="sec"
              value={form[`rest_${r.key}`]}
              onChange={set(`rest_${r.key}`)}
              decimal={false}
              error={errors[`rest_${r.key}`]}
              hint={Number(form[`rest_${r.key}`]) > 0 ? fmtClock(Number(form[`rest_${r.key}`])) : 'No timer'}
            />
          ))}
        </div>
        <p className="xs faint" style={{ marginTop: 10 }}>
          Each exercise in My program can set its own rest time; these apply everywhere else.
        </p>
      </Card>

      <Card title="Intensity and progression">
        <div className="stack">
          <div className={styles.grid}>
            <NumberInput label="Target reps in reserve (RIR)" value={form.targetRir} onChange={set('targetRir')} error={errors.targetRir} hint="How many reps you aim to leave in the tank on working sets" />
          </div>
          <Toggle
            label="Log RPE as well as RIR"
            description="Adds an RPE field to each set during a workout."
            checked={!!profile.intensity?.trackRpe}
            onChange={(v) => quick({ intensity: { targetRir: Number(profile.intensity?.targetRir ?? 2), trackRpe: v } })}
          />
          <div className="stack-sm">
            <span className="small">Sessions at the top of the range before suggesting more weight</span>
            <Segmented
              size="sm"
              ariaLabel="Sessions before progressing"
              value={profile.prefs?.progressionSessions || 1}
              onChange={(v) => quick({ prefs: { progressionSessions: v } })}
              options={[
                { value: 1, label: '1 session' },
                { value: 2, label: '2 sessions' },
                { value: 3, label: '3 sessions' },
              ]}
            />
            <span className="xs muted">More sessions means slower, more conservative jumps. You always accept or decline each suggestion.</span>
          </div>
          <p className="xs muted">
            Schedule modes, such as University and Vacation, are added, edited and switched in <Link href="/program">My program</Link>.
          </p>
        </div>
      </Card>

      <div className={styles.saveBar}>
        {dirty && <span className="xs muted">Unsaved changes</span>}
        <Button type="button" variant="ghost" disabled={!dirty || busy} onClick={() => (setForm(base), setErrors({}))}>
          Reset
        </Button>
        <Button type="submit" variant="primary" icon={Save} loading={busy} disabled={!dirty}>
          Save training settings
        </Button>
      </div>
    </form>
  );
}
