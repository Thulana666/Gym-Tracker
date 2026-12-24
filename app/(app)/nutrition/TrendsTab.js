'use client';
import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Segmented } from '@/components/ui/Form';
import { CardsSkeleton, ErrorState, EmptyState, Stat } from '@/components/ui/Feedback';
import { ChartFrame, ColumnChart } from '@/components/charts/Charts';
import ShareButton from '@/components/app/ShareButton';
import { useApi } from '@/lib/client/useApi';
import { nutritionTrendCard } from '@/lib/calc/shareCards';
import { fmtDate } from '@/lib/dates';
import { fmtNumber } from '@/lib/units';
import styles from './nutrition.module.css';

const day = (v) => fmtDate(v, { day: 'numeric', month: 'short' });

export default function TrendsTab() {
  const [days, setDays] = useState('30');
  const { data, error, loading, reload } = useApi(`/api/nutrition/summary?days=${days}`);
  if (loading) return <CardsSkeleton count={2} h={240} />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  const t = data.targets || {};
  // Days with nothing logged stay empty rather than reading as zero intake.
  const series = data.series.map((s) => ({ dateKey: s.dateKey, kcal: s.logged ? s.kcal : null, protein: s.logged ? s.protein : null, meals: s.meals }));
  const logged = data.daysLogged;

  return (
    <div className="stack-lg">
      <div className="between">
        <Segmented
          size="sm"
          ariaLabel="Range"
          value={days}
          onChange={setDays}
          options={[
            { value: '7', label: '7 days' },
            { value: '30', label: '30 days' },
            { value: '90', label: '90 days' },
          ]}
        />
        <ShareButton size="sm" card={nutritionTrendCard(data)} />
      </div>
      {!logged ? (
        <EmptyState title="Nothing logged in this range">Daily totals and averages appear once you log food.</EmptyState>
      ) : (
        <>
          <div className={styles.stats}>
            <Stat label="Days logged" value={`${logged}/${data.series.length}`} sub="Averages use logged days only" />
            <Stat label="Average calories" value={fmtNumber(data.avgKcal)} unit="kcal" sub={t.calories ? `target ${fmtNumber(t.calories)}` : undefined} />
            <Stat label="Average protein" value={fmtNumber(data.avgProtein)} unit="g" sub={t.proteinG ? `target ${t.proteinG} g` : undefined} />
            <Stat
              label="Protein target hit"
              value={data.proteinHitDays == null ? '—' : `${data.proteinHitDays}/${logged}`}
              sub={data.calorieOnTargetDays == null ? 'Set targets to track this' : `calories within 10%: ${data.calorieOnTargetDays}/${logged} days`}
            />
          </div>
          <div className="grid-2">
            <Card tight>
              <ChartFrame
                title="Calories"
                caption="Per logged day. Empty days were not logged."
                data={series.filter((s) => s.kcal != null)}
                columns={[
                  { key: 'dateKey', label: 'Date', format: day },
                  { key: 'kcal', label: 'kcal', align: 'right', format: (v) => fmtNumber(v) },
                  { key: 'meals', label: 'Meals', align: 'right' },
                ]}
              >
                <ColumnChart data={series} xKey="dateKey" formatX={day} series={[{ key: 'kcal', label: 'Calories', unit: 'kcal' }]} refLines={t.calories ? [{ label: 'Target', value: t.calories }] : []} formatValue={(v) => fmtNumber(v)} />
              </ChartFrame>
            </Card>
            <Card tight>
              <ChartFrame
                title="Protein"
                caption="Grams per logged day."
                data={series.filter((s) => s.protein != null)}
                columns={[
                  { key: 'dateKey', label: 'Date', format: day },
                  { key: 'protein', label: 'g', align: 'right', format: (v) => fmtNumber(v) },
                ]}
              >
                <ColumnChart data={series} xKey="dateKey" formatX={day} series={[{ key: 'protein', label: 'Protein', unit: 'g', color: 'var(--series-2)' }]} refLines={t.proteinG ? [{ label: 'Target', value: t.proteinG }] : []} formatValue={(v) => fmtNumber(v)} />
              </ChartFrame>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
