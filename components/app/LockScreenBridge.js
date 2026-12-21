'use client';
import { useEffect } from 'react';
import { useProfile } from './ProfileContext';
import { subscribeActive } from '@/lib/client/activeWorkout';
import { ensurePush, showLockCard, clearLockCard, collectLockChanges } from '@/lib/client/push';

/**
 * Moves the workout to the lock screen when the app goes to the background and picks up the
 * buttons pressed there when it comes back. Mounted once, so it also covers a minimised workout.
 */
export default function LockScreenBridge() {
  const { profile } = useProfile();
  const userId = profile?.user;
  const alert = profile?.prefs?.restNotify === true;
  const lock = profile?.prefs?.lockScreen !== false;
  const vibrate = profile?.prefs?.vibration !== false;

  useEffect(() => {
    if (userId && (alert || lock)) ensurePush(userId).catch(() => {}); // offline: tried again when needed
  }, [userId, alert, lock]);

  useEffect(() => {
    if (!userId) return;
    const onVisibility = () => (document.visibilityState === 'hidden' ? showLockCard(userId, { lock, alert, vibrate }) : collectLockChanges());
    const onMessage = (e) => e.data?.type === 'LOCK_ACTION' && collectLockChanges();
    if (document.visibilityState === 'visible') collectLockChanges();
    document.addEventListener('visibilitychange', onVisibility);
    navigator.serviceWorker?.addEventListener('message', onMessage);
    const unsubscribe = subscribeActive((workout) => !workout && clearLockCard(userId));
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      navigator.serviceWorker?.removeEventListener('message', onMessage);
      unsubscribe();
    };
  }, [userId, lock, alert, vibrate]);

  return null;
}
