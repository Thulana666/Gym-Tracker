'use client';
import dynamic from 'next/dynamic';
import { Card } from '@/components/ui/Card';
import { CardsSkeleton, ErrorState, EmptyState } from '@/components/ui/Feedback';
import { ChartFrame, ColumnChart } from '@/components/charts/Charts';
import ShareButton from '@/components/app/ShareButton';
import { useApi } from '@/lib/client/useApi';
import { musclesCard } from '@/lib/calc/shareCards';
import { useUnits } from '@/components/app/ProfileContext';
import { MUSCLE_LABEL } from '@/lib/constants';
import { kgToDisplay, fmtNumber } from '@/lib/units';
import { fmtDate, diffDays } from '@/lib/dates';
import styles from './progress.module.css';

const MuscleWeeks = dynamic(() => import('./MuscleWeeks'), { loading: () => <CardsSkeleton count={2} h={320} /> });

export default function MusclesTab({ range }) {
  const u = useUnits();
  const { data, error, loading, reload } = useApi(`/api/analytics?range=${range}`);
  if (loading) return <CardsSkeleton count={1} h={420} />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  const rows = data.muscles
    .map((m) => ({ ...m, label: MUSCLE_LABEL[m.muscle], volume: Math.round(kgToDisplay(m.volumeKg, u)) }))
    .sort((a, b) => b.directPerWeek + b.indirectPerWeek - (a.directPerWeek + a.indirectPerWeek));
  const trained = rows.filter((r) => r.direct || r.indirect);

  if (!trained.length)
    return (
      <div className="stack-lg">
        <EmptyState title="No working sets in this range">Muscle volume appears once you log workouts.</EmptyState>
        <MuscleWeeks />
      </div>
    );

  const weeks = Math.max(1, (diffDays(data.from, data.today) + 1) / 7);
  const card = musclesCard({ average: true, from: data.from, to: data.today, rows: rows.map((r) => ({ label: r.label, sets: r.directPerWeek })), total: rows.reduce((n, r) => n + r.direct, 0) / weeks });

  return (
    <div className="stack-lg">
      <Card tight>
        <ChartFrame
          title="Weekly sets per muscle"
          actions={<ShareButton small card={card} />}
          caption="Direct: sets where the muscle is the main target (1 each). Indirect: an estimate, half a set for each secondary muscle unless you set another share. A bench press adds 1 chest set and 0.5 each to triceps and shoulders."
          data={rows}
          columns={[
            { key: 'label', label: 'Muscle' },
            { key: 'directPerWeek', label: 'Direct / week', align: 'right' },
            { key: 'indirectPerWeek', label: 'Indirect / week', align: 'right' },
            { key: 'direct', label: 'Direct total', align: 'right' },
            { key: 'volume', label: `Direct volume (${u})`, align: 'right', format: (v) => fmtNumber(v) },
          ]}
        >
          <ColumnChart
            data={rows}
            xKey="label"
            layout="vertical"
            height={Math.max(260, rows.length * 34)}
            series={[
              { key: 'directPerWeek', label: 'Direct', unit: 'sets/wk' },
              { key: 'indirectPerWeek', label: 'Indirect', unit: 'sets/wk' },
            ]}
            formatValue={(v) => fmtNumber(v, 1)}
          />
        </ChartFrame>
      </Card>
      <p className={`xs muted ${styles.footnote}`}>
        Weekly averages from {fmtDate(data.from, { day: 'numeric', month: 'short', year: 'numeric' })} to today
        {diffDays(data.from, data.today) < 7 ? ', counted as one week until a full week has passed' : ''}. There is no single correct number of sets; use this to spot muscles that are getting much less work than you intended.
      </p>
      <MuscleWeeks />
    </div>
  );
}
