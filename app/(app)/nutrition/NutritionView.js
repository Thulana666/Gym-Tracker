'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Segmented } from '@/components/ui/Form';
import { PageHeader } from '@/components/ui/Feedback';
import { useProfile } from '@/components/app/ProfileContext';
import { todayKey } from '@/lib/dates';
import DayLog from './DayLog';
import PlanTab from './PlanTab';
import TrendsTab from './TrendsTab';
import styles from './nutrition.module.css';

const TABS = [
  { value: 'day', label: 'Log' },
  { value: 'plan', label: 'Meal plan' },
  { value: 'trends', label: 'Trends' },
];
const isKey = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');

export default function NutritionView() {
  const router = useRouter();
  const params = useSearchParams();
  const { profile, reload } = useProfile();
  const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'day';
  const today = todayKey();
  const date = isKey(params.get('date')) && params.get('date') <= today ? params.get('date') : today;
  const go = (patch) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) next.set(k, v);
    router.replace(`/nutrition?${next}`, { scroll: false });
  };
  return (
    <div className="page">
      <PageHeader eyebrow="Fuel" title="Nutrition" subtitle="Lean bulk: enough protein every day and a small, steady surplus. Targets are starting points you adjust from your weight trend." />
      <div className={styles.tabsBar}>
        <Segmented ariaLabel="Nutrition sections" options={TABS} value={tab} onChange={(v) => go({ tab: v })} />
      </div>
      {tab === 'day' && <DayLog date={date} setDate={(d) => go({ date: d })} profile={profile} onTargetsSaved={reload} />}
      {tab === 'plan' && <PlanTab />}
      {tab === 'trends' && <TrendsTab />}
    </div>
  );
}
