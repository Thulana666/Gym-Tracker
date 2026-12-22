'use client';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { Segmented } from '@/components/ui/Form';
import { CardsSkeleton, PageHeader } from '@/components/ui/Feedback';
import { RANGES } from '@/lib/constants';
import Overview from './Overview';
import OverloadTab from './OverloadTab';
import RecordsTab from './RecordsTab';
import MusclesTab from './MusclesTab';
import StrengthTab from './StrengthTab';
import styles from './progress.module.css';

const InsightsTab = dynamic(() => import('./InsightsTab'), { loading: () => <CardsSkeleton count={4} h={220} /> });

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'insights', label: 'Smart insights' },
  { value: 'overload', label: 'Overload' },
  { value: 'strength', label: 'Strength' },
  { value: 'records', label: 'Records' },
  { value: 'muscles', label: 'Muscles' },
];
const RANGED = new Set(['overview', 'strength', 'muscles']);

export default function ProgressView() {
  const router = useRouter();
  const params = useSearchParams();
  const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'overview';
  const range = RANGES.some((r) => r.key === params.get('range')) ? params.get('range') : '90d';
  const go = (patch) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) next.set(k, v);
    router.replace(`/progress?${next}`, { scroll: false });
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Analytics" title="Progress" subtitle="Measured from your logged sessions. Estimates and suggestions are labelled." />
      <div className={styles.tabsBar}>
        <Segmented ariaLabel="Progress sections" options={TABS} value={tab} onChange={(v) => go({ tab: v })} className={styles.tabs} />
        {RANGED.has(tab) && (
          <Segmented size="sm" ariaLabel="Time range" options={RANGES.map((r) => ({ value: r.key, label: r.label }))} value={range} onChange={(v) => go({ range: v })} />
        )}
      </div>
      {tab === 'overview' && <Overview range={range} />}
      {tab === 'insights' && <InsightsTab />}
      {tab === 'overload' && <OverloadTab />}
      {tab === 'strength' && <StrengthTab range={range} initialId={params.get('exercise')} onPick={(id) => go({ exercise: id })} />}
      {tab === 'records' && <RecordsTab />}
      {tab === 'muscles' && <MusclesTab range={range} />}
    </div>
  );
}
