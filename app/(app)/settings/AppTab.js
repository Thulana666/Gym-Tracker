'use client';
import { useRef, useState, useSyncExternalStore } from 'react';
import { Moon, Sun, BellRing, Smartphone, Download, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Segmented, Toggle } from '@/components/ui/Form';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/components/app/ProfileContext';
import { applyPrefs, systemReducedMotion } from '@/lib/client/prefs';
import { enableNotifications, permissionNow, sendTestPush } from '@/lib/client/push';
import { BLOCKED_HELP } from '@/components/workout/NotificationPrompt';
import { subscribePwa, pwaState, pwaServerState, promptInstall, applyUpdate, isIos } from '@/lib/client/pwa';

const noop = () => () => {};

export default function AppTab() {
  const toast = useToast();
  const { profile, update } = useProfile();
  const prefs = profile.prefs || {};
  const origin = useRef(null);
  const [permission, setPermission] = useState(null);
  const initialPermission = useSyncExternalStore(noop, permissionNow, () => 'default');
  const perm = permission || initialPermission;
  const reducedBySystem = useSyncExternalStore(noop, systemReducedMotion, () => false);
  const pwa = useSyncExternalStore(subscribePwa, pwaState, pwaServerState);
  const ios = useSyncExternalStore(noop, isIos, () => false);

  const save = async (patch) => {
    try {
      await update({ prefs: patch });
    } catch (e) {
      toast.error(e.message);
    }
  };
  const setTheme = (theme) => {
    applyPrefs({ ...prefs, theme }, origin.current);
    save({ theme });
  };
  const setAnimations = (animations) => {
    applyPrefs({ ...prefs, animations });
    save({ animations });
  };
  const setNotify = async (key, on) => {
    if (!on) return save({ [key]: false });
    try {
      const result = await enableNotifications(profile.user);
      setPermission(permissionNow());
      if (result === 'on') return save({ [key]: true });
      if (result === 'denied') toast.error(BLOCKED_HELP);
      if (result === 'unsupported') toast.error('This browser does not support notifications.');
    } catch (e) {
      toast.error(e.message || 'This phone could not be registered for notifications. Try again.');
    }
  };
  const [testing, setTesting] = useState(false);
  const test = async () => {
    setTesting(true);
    try {
      await sendTestPush(profile.user);
      toast.success('Lock your phone now. The notification arrives in about 6 seconds.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="stack-lg">
      <Card title="App on this device" icon={Smartphone}>
        <div className="stack">
          {pwa.updateReady && (
            <div className="between" style={{ gap: 12, flexWrap: 'wrap' }}>
              <span className="small">A new version is ready.</span>
              <Button size="sm" variant="primary" icon={RefreshCw} onClick={applyUpdate}>
                Update now
              </Button>
            </div>
          )}
          {pwa.installed ? (
            <p className="small muted">Installed. It opens full screen and keeps working offline.</p>
          ) : pwa.canInstall ? (
            <div className="between" style={{ gap: 12, flexWrap: 'wrap' }}>
              <span className="small muted">Install for a full-screen app, a home-screen icon and offline logging.</span>
              <Button
                size="sm"
                variant="glass"
                icon={Download}
                onClick={async () => {
                  const r = await promptInstall();
                  if (r === 'accepted') toast.success('Installed.');
                }}
              >
                Install app
              </Button>
            </div>
          ) : ios ? (
            <p className="small muted">To install on iPhone or iPad: open this site in Safari, tap Share, then Add to Home Screen.</p>
          ) : (
            <p className="small muted">To install, use your browser menu and choose Install app or Add to Home Screen. The option appears once the site has loaded in a supported browser.</p>
          )}
        </div>
      </Card>

      <Card title="Appearance">
        <div className="stack">
          <div className="stack-sm" onPointerDown={(e) => (origin.current = { x: e.clientX, y: e.clientY })}>
            <span className="small">Theme</span>
            <Segmented
              ariaLabel="Theme"
              value={prefs.theme || 'dark'}
              onChange={setTheme}
              options={[
                { value: 'dark', label: 'Dark', icon: Moon },
                { value: 'light', label: 'Light', icon: Sun },
              ]}
            />
          </div>
          <div className="stack-sm">
            <span className="small">Animations</span>
            <Segmented
              ariaLabel="Animations"
              value={prefs.animations || 'full'}
              onChange={setAnimations}
              options={[
                { value: 'full', label: 'Full' },
                { value: 'reduced', label: 'Reduced' },
                { value: 'off', label: 'Off' },
              ]}
            />
            <span className="xs muted">
              Reduced keeps quick fades and drops sliding, springing and card tilt. Off removes animation entirely.
              {reducedBySystem && ' Your device asks for reduced motion, so Full behaves like Reduced.'}
            </span>
          </div>
        </div>
      </Card>

      <Card title="During a workout">
        <div className="stack">
          <Toggle label="Start the rest timer automatically" description="Starts when you tick off a working set." checked={prefs.autoRestTimer !== false} onChange={(v) => save({ autoRestTimer: v })} />
          <Toggle label="Sound when rest is over" checked={prefs.sound !== false} onChange={(v) => save({ sound: v })} />
          <Toggle label="Vibrate when rest is over" description="Phones only; some browsers ignore it." checked={prefs.vibration !== false} onChange={(v) => save({ vibration: v })} />
          <Toggle label="Keep the screen awake" description="Stops the phone locking while a workout is open." checked={prefs.wakeLock !== false} onChange={(v) => save({ wakeLock: v })} />
          <Toggle label="Celebrate personal records" description="Shows a banner when a set beats a valid previous best." checked={prefs.prAlerts !== false} onChange={(v) => save({ prAlerts: v })} />
        </div>
      </Card>

      <Card title="Notifications" icon={BellRing}>
        <div className="stack">
          <Toggle
            label="Alert me when rest is over"
            description="Sounds and vibrates while the phone is locked or you are in another app. On iPhone this needs the app added to the Home Screen."
            checked={prefs.restNotify === true && perm === 'granted'}
            onChange={(v) => setNotify('restNotify', v)}
            disabled={perm === 'unsupported'}
          />
          <Toggle
            label="Workout on the lock screen"
            description="Shows your next set and rest, with buttons to tick a set, change exercise, add rest or skip it."
            checked={prefs.lockScreen !== false && perm === 'granted'}
            onChange={(v) => setNotify('lockScreen', v)}
            disabled={perm === 'unsupported'}
          />
          {perm === 'denied' && <p className="xs" style={{ color: 'var(--amber)' }}>{BLOCKED_HELP}</p>}
          {perm === 'granted' && (
            <div className="stack-sm">
              <Button size="sm" variant="glass" style={{ justifySelf: 'start', alignSelf: 'start' }} onClick={test} loading={testing}>
                Send a test notification
              </Button>
              <span className="xs muted">Nothing arrives? Open App info for 666 Fitness (or Chrome) in Android settings and allow notifications, including on the lock screen.</span>
            </div>
          )}
          <p className="xs muted">Achievements, records and sync messages appear under the bell in the app. They are never sent anywhere else.</p>
        </div>
      </Card>
    </div>
  );
}
