'use client';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Form';
import { CardsSkeleton, ErrorState, EmptyState, Stat } from '@/components/ui/Feedback';
import { ChartFrame, TrendChart, ColumnChart } from '@/components/charts/Charts';
import ShareButton from '@/components/app/ShareButton';
import { useApi } from '@/lib/client/useApi';
import { exerciseCard } from '@/lib/calc/shareCards';
import { useUnits } from '@/components/app/ProfileContext';
import { kgToDisplay, round, fmtNumber } from '@/lib/units';
import { fmtDate } from '@/lib/dates';
import styles from './progress.module.css';

export default function StrengthTab({ range, initialId, onPick }) {
  const u = useUnits();
  const a = useApi('/api/analytics?range=all');
  const tracked = (a.data?.tracked || []).filter((t) => t.exercise.loadType !== 'duration');
  const id = tracked.some((t) => String(t.exerciseId) === initialId) ? initialId : tracked[0] ? String(tracked[0].exerciseId) : null;
  const h = useApi(id ? `/api/exercises/${id}/history?range=${range}` : null);

  if (a.loading) return <CardsSkeleton count={2} h={260} />;
  if (a.error && !a.data) return <ErrorState error={a.error} onRetry={a.reload} />;
  if (!tracked.length) return <EmptyState title="No lifts logged yet">Strength charts appear for every exercise once you log it.</EmptyState>;

  const w = (kg) => round(kgToDisplay(kg || 0, u), 1);
  const ex = tracked.find((t) => String(t.exerciseId) === id)?.exercise;
  const weighted = ex?.loadType === 'weighted';
  const series = (h.data?.series || []).map((p) => ({ ...p, topWeight: w(p.topWeight), e1rm: w(p.e1rm), volume: Math.round(kgToDisplay(p.volume, u)) }));
  const b = h.data?.bests;

  return (
    <div className="stack-lg">
      <div className={styles.pickRow}>
        <Select
          label="Exercise"
          value={id || ''}
          onChange={(e) => onPick(e.target.value)}
          options={tracked.map((t) => ({ value: String(t.exerciseId), label: `${t.exercise.name} (${t.sessions} session${t.sessions === 1 ? '' : 's'})` }))}
        />
        {ex && (
          <Link href={`/exercises/${id}`} className="btn btn-ghost">
            Exercise details
          </Link>
        )}
        {ex && b && <ShareButton card={exerciseCard({ exercise: ex, bests: b, series: h.data.series, units: u })} />}
      </div>
      {b && (
        <div className={styles.stats4}>
          <Stat label="Heaviest" value={b.maxWeight ? w(b.maxWeight) : '—'} unit={b.maxWeight ? u : undefined} sub={b.maxWeight ? `× ${b.maxWeightReps} reps` : undefined} />
          <Stat label="Est. 1RM" value={b.maxE1rm ? w(b.maxE1rm) : '—'} unit={b.maxE1rm ? u : undefined} sub="Estimate" />
          <Stat label="Best session volume" value={b.maxVolume ? fmtNumber(w(b.maxVolume)) : '—'} unit={b.maxVolume ? u : undefined} />
          <Stat label="Sessions" value={b.sessions} sub={b.firstDateKey ? `since ${fmtDate(b.firstDateKey)}` : undefined} />
        </div>
      )}
      <div className="grid-2">
        <Card tight>
          <ChartFrame
            title={weighted ? 'Top set and estimated 1RM' : 'Top set reps'}
            caption={weighted ? `Per session, in ${u}. The dots are sessions.` : 'Best reps per session.'}
            data={series}
            columns={[
              { key: 'dateKey', label: 'Date', format: (v) => fmtDate(v, { day: 'numeric', month: 'short', year: '2-digit' }) },
              { key: 'topWeight', label: `Top set (${u})`, align: 'right', format: (v, r) => `${v} × ${r.topReps}` },
              ...(weighted ? [{ key: 'e1rm', label: `e1RM (${u})`, align: 'right' }] : []),
            ]}
            empty={<p className={styles.empty}>{h.loading ? 'Loading…' : 'No sessions in this range.'}</p>}
          >
            <TrendChart
              data={series}
              series={weighted ? [{ key: 'e1rm', label: 'Estimated 1RM', unit: u, area: true }, { key: 'topWeight', label: 'Top set', unit: u }] : [{ key: 'topReps', label: 'Reps', unit: 'reps', area: true }]}
              formatValue={(v) => fmtNumber(v, 1)}
            />
          </ChartFrame>
        </Card>
        <Card tight>
          <ChartFrame
            title="Session volume"
            caption={`Working-set weight × reps for this exercise, in ${u}.`}
            data={series}
            columns={[
              { key: 'dateKey', label: 'Date', format: (v) => fmtDate(v, { day: 'numeric', month: 'short', year: '2-digit' }) },
              { key: 'sets', label: 'Sets', align: 'right' },
              { key: 'reps', label: 'Reps', align: 'right' },
              { key: 'volume', label: `Volume (${u})`, align: 'right', format: (v) => fmtNumber(v) },
            ]}
            empty={<p className={styles.empty}>{h.loading ? 'Loading…' : 'No sessions in this range.'}</p>}
          >
            <ColumnChart data={series} xKey="dateKey" series={[{ key: 'volume', label: 'Volume', unit: u }]} formatValue={(v) => fmtNumber(v)} />
          </ChartFrame>
        </Card>
      </div>
    </div>
  );
}
