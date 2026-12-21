'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { User, Dumbbell, Palette, Database, ShieldCheck } from 'lucide-react';
import { PageHeader, CardsSkeleton, ErrorState } from '@/components/ui/Feedback';
import { useProfile } from '@/components/app/ProfileContext';
import ProfileTab from './ProfileTab';
import TrainingTab from './TrainingTab';
import AppTab from './AppTab';
import DataTab from './DataTab';
import AccountTab from './AccountTab';
import styles from './settings.module.css';

const TABS = [
  { value: 'profile', label: 'Profile', icon: User },
  { value: 'training', label: 'Training', icon: Dumbbell },
  { value: 'app', label: 'App', icon: Palette },
  { value: 'data', label: 'Data', icon: Database },
  { value: 'account', label: 'Account', icon: ShieldCheck },
];

export default function SettingsView() {
  const router = useRouter();
  const params = useSearchParams();
  const { profile, error, loading, reload } = useProfile();
  const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'profile';
  let body;
  if (!profile && loading) body = <CardsSkeleton count={3} />;
  else if (!profile) body = <ErrorState error={error} onRetry={reload} />;
  else if (tab === 'profile') body = <ProfileTab key={profile.units} />;
  else if (tab === 'training') body = <TrainingTab />;
  else if (tab === 'app') body = <AppTab />;
  else if (tab === 'data') body = <DataTab />;
  else body = <AccountTab />;
  return (
    <div className="page">
      <PageHeader eyebrow="You" title="Settings" />
      <div className={styles.layout}>
        <nav className={styles.nav} aria-label="Settings sections">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              className={`${styles.navBtn} ${t.value === tab ? styles.navActive : ''}`}
              aria-current={t.value === tab ? 'page' : undefined}
              onClick={() => router.replace(`/settings?tab=${t.value}`, { scroll: false })}
            >
              <t.icon size={16} aria-hidden />
              {t.label}
            </button>
          ))}
        </nav>
        <div className={styles.body}>{body}</div>
      </div>
    </div>
  );
}
