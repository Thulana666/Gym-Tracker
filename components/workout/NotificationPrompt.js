'use client';
import { useState, useSyncExternalStore } from 'react';
import { BellRing } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/components/app/ProfileContext';
import { enableNotifications, permissionNow } from '@/lib/client/push';
import styles from './workout.module.css';

const DISMISSED = 't666:notify-prompt';
const noop = () => () => {};
const dismissedNow = () => {
  try {
    return localStorage.getItem(DISMISSED) === '1';
  } catch {
    return false;
  }
};

export const BLOCKED_HELP = 'Notifications are blocked for this app. On Android: hold the 666 Fitness icon, tap App info, then Notifications, and allow them. In Chrome: menu, Settings, Site settings, Notifications.';

/** Offers rest alerts and the lock-screen card at the start of a workout, until answered. */
export default function NotificationPrompt() {
  const toast = useToast();
  const { profile, update } = useProfile();
  const permission = useSyncExternalStore(noop, permissionNow, () => 'unsupported');
  const dismissed = useSyncExternalStore(noop, dismissedNow, () => true);
  const [closed, setClosed] = useState(false);
  const [busy, setBusy] = useState(false);
  if (closed || dismissed || permission !== 'default' || !profile) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISSED, '1');
    setClosed(true);
  };
  const turnOn = async () => {
    setBusy(true);
    try {
      const result = await enableNotifications(profile.user);
      if (result === 'on') {
        await update({ prefs: { restNotify: true, lockScreen: true } });
        toast.success('Lock your phone during a workout to see it there.');
        setClosed(true);
      } else if (result === 'denied') {
        toast.error(BLOCKED_HELP);
        setClosed(true);
      }
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.suggest} style={{ margin: '0 0 12px' }}>
      <BellRing size={16} aria-hidden />
      <div className="grow">
        <strong className="small">Workout and rest on your lock screen</strong>
        <p className="xs muted">See your next set, tick it off and hear when rest is over without unlocking.</p>
      </div>
      <div className="row">
        <Button size="sm" variant="ghost" onClick={dismiss}>
          Not now
        </Button>
        <Button size="sm" variant="primary" onClick={turnOn} loading={busy}>
          Turn on
        </Button>
      </div>
    </div>
  );
}
