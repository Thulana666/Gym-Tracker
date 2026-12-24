'use client';
import { Lightbulb, CalendarCheck } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { CardsSkeleton, ErrorState, Stat, EmptyState } from '@/components/ui/Feedback';
import { ChartFrame, ColumnChart, TrendChart } from '@/components/charts/Charts';
import InsightList from '@/components/app/InsightList';
import ShareButton from '@/components/app/ShareButton';
import { useApi } from '@/lib/client/useApi';
import { useUnits } from '@/components/app/ProfileContext';
import { overviewCard } from '@/lib/calc/shareCards';
import { fmtDate, fmtDuration } from '@/lib/dates';
import { kgToDisplay, fmtNumber, round } from '@/lib/units';
import styles from './progress.module.css';

const wk = (v) => fmtDate(v, { day: 'numeric', month: 'short' });

export default function Overview({ range }) {
  const u = useUnits();
  const { data, error, loading, reload } = useApi(`/api/analytics?range=${range}`);
  const ins = useApi('/api/insights');

  if (loading) return <CardsSkeleton count={4} h={220} />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  const s = data.summary;
  const useMonths = data.weekly.length > 26;
  const periods = (useMonths ? data.monthly : data.weekly).map((p) => ({
    ...p,
    volume: Math.round(kgToDisplay(p.volumeKg, u)),
    avgMin: p.sessions ? Math.round(p.durationSec / p.sessions / 60) : null,
  }));
  const consistency = data.consistencyWeeks.map((w) => ({ ...w, missedOrOpen: Math.max(0, w.planned - w.done) }));
  const xFmt = useMonths ? (v) => fmtDate(v, { month: 'short', year: '2-digit' }) : wk;
  const periodWord = useMonths ? 'month' : 'week';

  if (!s.sessions && !s.planned)
    return (
      <EmptyState icon={CalendarCheck} title="Nothing logged in this range">
        Charts fill in as you log workouts. Pick a longer range to see older sessions.
      </EmptyState>
    );

  return (
    <div className="stack-lg">
      {ins.data?.insights?.length > 0 && (
        <Card title="Insights" icon={Lightbulb}>
          <InsightList items={ins.data.insights} />
        </Card>
      )}

      <div className="between">
        <h2 className="section-title">Since {fmtDate(data.from, { day: 'numeric', month: 'short', year: 'numeric' })}</h2>
        <ShareButton size="sm" card={overviewCard({ summary: s, periods, byMonth: useMonths, from: data.from, today: data.today, units: u })} />
      </div>
      <div className={styles.stats}>
        <Stat label="Sessions" value={s.sessions} sub={`${s.perWeek} per week`} />
        <Stat
          label="Plan completion"
          value={s.completionPct != null ? `${s.completionPct}%` : '—'}
          sub={s.planned ? `${s.completedPlanned} of ${s.planned} planned${s.extra ? ` · ${s.extra} extra` : ''}` : 'No planned days yet'}
        />
        <Stat label="Missed" value={s.missed} sub={s.missed ? 'Planned days with no session' : 'None in this range'} />
        <Stat label="Average duration" value={s.sessions ? fmtDuration(s.avgDurationSec) : '—'} />
        <Stat label="Working sets" value={fmtNumber(s.workingSets)} />
        <Stat label="Reps" value={fmtNumber(s.reps)} />
        <Stat label="Volume" value={fmtNumber(kgToDisplay(s.volumeKg, u))} unit={u} sub="Weight × reps, working sets" />
        <Stat label="Records" value={s.prs} />
      </div>

      <div className="grid-2">
        <Card tight>
          <ChartFrame
            title="Consistency"
            caption="Planned days per week and how many had a session."
            data={consistency}
            columns={[
              { key: 'period', label: 'Week of', format: wk },
              { key: 'planned', label: 'Planned', align: 'right' },
              { key: 'done', label: 'Trained', align: 'right' },
              { key: 'pct', label: 'Completion', align: 'right', format: (v) => (v == null ? '—' : `${v}%`) },
            ]}
            empty={<p className={styles.empty}>No planned days in this range.</p>}
          >
            <ColumnChart
              data={consistency}
              xKey="period"
              formatX={wk}
              series={[
                { key: 'planned', label: 'Planned', unit: 'days', color: 'var(--chart-axis)' },
                { key: 'done', label: 'Trained', unit: 'days' },
              ]}
            />
          </ChartFrame>
        </Card>
        <Card tight>
          <ChartFrame
            title={`Working sets per ${periodWord}`}
            caption="Warm-ups excluded. Each exercise in a superset round counts once."
            data={periods}
            columns={[
              { key: 'period', label: useMonths ? 'Month' : 'Week of', format: xFmt },
              { key: 'sessions', label: 'Sessions', align: 'right' },
              { key: 'workingSets', label: 'Sets', align: 'right' },
              { key: 'reps', label: 'Reps', align: 'right' },
            ]}
          >
            <ColumnChart data={periods} xKey="period" formatX={xFmt} series={[{ key: 'workingSets', label: 'Working sets', unit: 'sets' }]} />
          </ChartFrame>
        </Card>
        <Card tight>
          <ChartFrame
            title={`Volume per ${periodWord}`}
            caption={`Weight × reps across working sets, in ${u}. Bodyweight exercises use your logged bodyweight.`}
            data={periods}
            columns={[
              { key: 'period', label: useMonths ? 'Month' : 'Week of', format: xFmt },
              { key: 'volume', label: `Volume (${u})`, align: 'right', format: (v) => fmtNumber(v) },
            ]}
          >
            <TrendChart data={periods} xKey="period" formatX={xFmt} yDomain={[0, 'auto']} series={[{ key: 'volume', label: 'Volume', unit: u, area: true }]} formatValue={(v) => fmtNumber(v)} />
          </ChartFrame>
        </Card>
        <Card tight>
          <ChartFrame
            title="Session length"
            caption={`Average minutes per session each ${periodWord}.`}
            data={periods.filter((p) => p.avgMin != null)}
            columns={[
              { key: 'period', label: useMonths ? 'Month' : 'Week of', format: xFmt },
              { key: 'avgMin', label: 'Minutes', align: 'right' },
            ]}
            empty={<p className={styles.empty}>No sessions in this range.</p>}
          >
            <TrendChart
              data={periods}
              xKey="period"
              formatX={xFmt}
              yDomain={[0, 'auto']}
              series={[{ key: 'avgMin', label: 'Average length', unit: 'min' }]}
              formatValue={(v) => fmtNumber(round(v, 0))}
            />
          </ChartFrame>
        </Card>
      </div>
    </div>
  );
}
