'use client';
import { useState } from 'react';
import { Scale, Trash2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button, IconButton } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Form';
import { ConfirmDialog } from '@/components/ui/Modal';
import { CardsSkeleton, ErrorState, EmptyState, Stat } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import { ChartFrame, TrendChart } from '@/components/charts/Charts';
import LogWeightModal from '@/components/app/LogWeightModal';
import ShareButton from '@/components/app/ShareButton';
import { useProfile, useUnits } from '@/components/app/ProfileContext';
import { useApi, invalidate } from '@/lib/client/useApi';
import { del } from '@/lib/client/api';
import { weightCard } from '@/lib/calc/shareCards';
import { RANGES } from '@/lib/constants';
import { kgToDisplay, round, fmtNumber } from '@/lib/units';
import { fmtDate, diffDays } from '@/lib/dates';
import styles from './body.module.css';

const signed = (v, d = 1) => (v > 0 ? `+${fmtNumber(v, d)}` : fmtNumber(v, d));

export default function WeightTab({ range, onRange }) {
  const toast = useToast();
  const u = useUnits();
  const { profile } = useProfile();
  const a = useApi(`/api/analytics?range=${range}`);
  const list = useApi('/api/body/measurements?limit=60');
  const [logOpen, setLogOpen] = useState(false);
  const [remove, setRemove] = useState(null);
  const [busy, setBusy] = useState(false);

  if (a.loading) return <CardsSkeleton count={3} h={220} />;
  if (a.error && !a.data) return <ErrorState error={a.error} onRetry={a.reload} />;

  const w = (kg) => (kg == null ? null : round(kgToDisplay(kg, u), 1));
  const wt = a.data.weight;
  const pts = wt.points.map((p) => ({ dateKey: p.dateKey, value: w(p.value), avg: w(p.avg) }));
  const first = wt.points[0];
  const last = wt.points[wt.points.length - 1];
  const span = first && last ? diffDays(first.dateKey, last.dateKey) : 0;
  // Rate from the 7-day averages, so one heavy or light morning does not swing it.
  const ratePerWeekKg = span >= 14 && first.avg != null && last.avg != null ? ((last.avg - first.avg) / span) * 7 : null;
  const ratePct = ratePerWeekKg != null && last.avg ? (ratePerWeekKg / last.avg) * 100 : null;
  const heightM = profile?.heightCm ? profile.heightCm / 100 : null;
  const latestKg = wt.latest;
  const bmi = latestKg && heightM ? round(latestKg / (heightM * heightM), 1) : null;
  const entries = (list.data?.items || []).filter((m) => m.weightKg != null);
  // Keep the target line on screen even when it is far from the current weight.
  const ys = pts.flatMap((p) => [p.value, p.avg]).filter((v) => v != null);
  if (wt.target) ys.push(w(wt.target));
  const yDomain = ys.length ? [Math.floor(Math.min(...ys) - 1), Math.ceil(Math.max(...ys) + 1)] : undefined;

  const refresh = () => {
    a.reload();
    list.reload();
  };
  const doRemove = async () => {
    setBusy(true);
    try {
      await del(`/api/body/measurements/${remove._id}`);
      toast.success('Entry deleted.');
      invalidate('/api/');
      setRemove(null);
      refresh();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack-lg">
      <div className="between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <Segmented size="sm" ariaLabel="Time range" options={RANGES.map((r) => ({ value: r.key, label: r.label }))} value={range} onChange={onRange} />
        <div className="row-wrap">
          <ShareButton card={weightCard({ points: wt.points, targetKg: wt.target, units: u })} />
          <Button variant="primary" icon={Scale} onClick={() => setLogOpen(true)}>
            Log bodyweight
          </Button>
        </div>
      </div>

      {!pts.length ? (
        <EmptyState icon={Scale} title="No weigh-ins in this range" action={<Button onClick={() => setLogOpen(true)}>Log your first weigh-in</Button>}>
          Weigh in a few mornings a week. The 7-day average smooths out water and food swings.
        </EmptyState>
      ) : (
        <>
          <div className={styles.stats}>
            <Stat label="Latest" value={w(latestKg)} unit={u} sub={last ? fmtDate(last.dateKey) : undefined} />
            <Stat label="7-day average" value={w(last?.avg)} unit={u} />
            <Stat label="Change in range" value={wt.change != null ? signed(w(wt.change)) : '—'} unit={wt.change != null ? u : undefined} sub={first ? `since ${fmtDate(first.dateKey)}` : undefined} />
            <Stat
              label="Weekly rate"
              value={ratePerWeekKg != null ? signed(round(kgToDisplay(ratePerWeekKg, u), 2), 2) : '—'}
              unit={ratePerWeekKg != null ? `${u}/wk` : undefined}
              sub={ratePct != null ? `Estimate · ${signed(round(ratePct, 2), 2)}% of bodyweight` : 'Needs 2+ weeks of weigh-ins'}
            />
          </div>

          <Card tight>
            <ChartFrame
              title="Bodyweight"
              caption={`Dots are single weigh-ins; the line is the 7-day average, in ${u}.${wt.target ? ' Dashed line: your target.' : ''}`}
              data={pts}
              columns={[
                { key: 'dateKey', label: 'Date', format: (v) => fmtDate(v, { day: 'numeric', month: 'short', year: '2-digit' }) },
                { key: 'value', label: `Weigh-in (${u})`, align: 'right' },
                { key: 'avg', label: `7-day avg (${u})`, align: 'right' },
              ]}
            >
              <TrendChart
                data={pts}
                height={260}
                series={[
                  { key: 'avg', label: '7-day average', unit: u, area: true },
                  { key: 'value', label: 'Weigh-in', unit: u, points: true, color: 'var(--muted)' },
                ]}
                refLines={wt.target ? [{ label: 'Target', value: w(wt.target) }] : []}
                yDomain={yDomain}
                formatValue={(v) => fmtNumber(v, 1)}
              />
            </ChartFrame>
          </Card>
        </>
      )}

      <div className="grid-2">
        <Card title="Lean bulk pace" tight>
          <p className="small">
            {ratePct == null
              ? 'Once you have two weeks of weigh-ins, your weekly rate shows here.'
              : ratePct > 0.5
                ? `You are gaining about ${round(ratePct, 2)}% of bodyweight per week, which is on the fast side for a lean bulk. If waist size is climbing too, a slightly smaller surplus keeps more of the gain as muscle.`
                : ratePct < 0
                  ? 'Your average is trending down. If you intend to gain, a small increase in daily food (around 100–150 kcal) is a gentle first step.'
                  : `You are gaining about ${round(ratePct, 2)}% of bodyweight per week, a steady lean-bulk pace.`}
          </p>
          <p className="xs muted" style={{ marginTop: 8 }}>
            <span className="badge badge-orange">Suggestion</span> A common lean-bulk guideline is roughly 0.25–0.5% of bodyweight per week. Adjust slowly and watch waist measurements alongside weight.
          </p>
        </Card>
        <Card title="BMI" tight>
          <div className="row" style={{ alignItems: 'baseline', gap: 10 }}>
            <span className="stat-value">{bmi ?? '—'}</span>
            <span className="xs muted">{heightM ? `at ${profile.heightCm} cm` : 'Add your height in Settings'}</span>
          </div>
          <p className="xs muted" style={{ marginTop: 8 }}>
            Information only. BMI uses height and weight, so it cannot tell muscle from fat and often reads high for people who lift. Waist measurements and photos say more about your progress.
          </p>
        </Card>
      </div>

      {entries.length > 0 && (
        <Card title="Weigh-ins" tight>
          <ul className={styles.entryList}>
            {entries.map((m) => (
              <li key={m._id}>
                <span className={styles.entryDate}>{fmtDate(m.dateKey, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                <strong className="grow">
                  {w(m.weightKg)} {u}
                </strong>
                <IconButton icon={Trash2} size="sm" label={`Delete weigh-in from ${fmtDate(m.dateKey)}`} onClick={() => setRemove(m)} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <LogWeightModal open={logOpen} onClose={() => setLogOpen(false)} units={u} onSaved={refresh} />
      <ConfirmDialog
        open={!!remove}
        onClose={() => setRemove(null)}
        onConfirm={doRemove}
        loading={busy}
        danger
        title="Delete this entry?"
        message={
          remove
            ? `The ${fmtDate(remove.dateKey)} entry will be removed${MEASURED(remove) ? ', including the tape measurements saved with it' : ''}. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
      />
    </div>
  );
}

const MEASURED = (m) => ['chest', 'shoulders', 'waist', 'hips', 'neck', 'bicepL', 'bicepR', 'thighL', 'thighR', 'calfL', 'calfR', 'forearmL', 'forearmR', 'bodyFatPct'].some((k) => m[k] != null);
