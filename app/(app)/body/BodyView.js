'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Segmented } from '@/components/ui/Form';
import { PageHeader } from '@/components/ui/Feedback';
import WeightTab from './WeightTab';
import MeasurementsTab from './MeasurementsTab';
import PhotosTab from './PhotosTab';
import styles from './body.module.css';

const TABS = [
  { value: 'weight', label: 'Weight' },
  { value: 'measurements', label: 'Measurements' },
  { value: 'photos', label: 'Photos' },
];

export default function BodyView() {
  const router = useRouter();
  const params = useSearchParams();
  const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'weight';
  const go = (patch) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) next.set(k, v);
    router.replace(`/body?${next}`, { scroll: false });
  };
  return (
    <div className="page">
      <PageHeader eyebrow="Physique" title="Body analytics" subtitle="Bodyweight, tape measurements and progress photos. Photos stay private to your account." />
      <div className={styles.tabsBar}>
        <Segmented ariaLabel="Body sections" options={TABS} value={tab} onChange={(v) => go({ tab: v })} />
      </div>
      {tab === 'weight' && <WeightTab range={params.get('range') || '90d'} onRange={(r) => go({ range: r })} />}
      {tab === 'measurements' && <MeasurementsTab />}
      {tab === 'photos' && <PhotosTab />}
    </div>
  );
}
