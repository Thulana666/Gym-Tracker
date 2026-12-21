'use client';
import { useRef, useState, useSyncExternalStore } from 'react';
import { Moon, Sun, BellRing, Smartphone, Download, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Segmented, Toggle } from '@/components/ui/Form';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/components/app/ProfileContext';
import { applyPrefs, systemReducedMotion } from '@/lib/client/prefs';
import { subscribePwa, pwaState, pwaServerState, promptInstall, applyUpdate, isIos } from '@/lib/client/pwa';

const noop = () => () => {};
const permissionNow = () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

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
  const setRestNotify = async (on) => {
    if (!on) return save({ restNotify: false });
    if (perm === 'unsupported') return toast.error('This browser does not support notifications.');
    let p = perm;
    if (p === 'default') p = await Notification.requestPermission();
    setPermission(p);
    if (p !== 'granted') return toast.error('Notifications are blocked for this site. Allow them in your browser settings, then try again.');
    save({ restNotify: true });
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
            label="Notify me when rest is over"
            description="A system notification while the app is in the background or the phone is locked. On iPhone this needs the app added to the Home Screen."
            checked={prefs.restNotify === true && perm === 'granted'}
            onChange={setRestNotify}
            disabled={perm === 'unsupported'}
          />
          {perm === 'denied' && <p className="xs" style={{ color: 'var(--amber)' }}>Notifications are blocked for this site in your browser settings.</p>}
          {prefs.restNotify && perm === 'granted' && (
            <Button
              size="sm"
              variant="ghost"
              style={{ justifySelf: 'start' }}
              onClick={async () => {
                const reg = await navigator.serviceWorker?.getRegistration();
                const opts = { body: 'This is what a finished rest timer looks like.', tag: 't666-test', icon: '/icons/icon-192.png' };
                if (reg) reg.showNotification('666 Fitness', opts);
                else new Notification('666 Fitness', opts);
              }}
            >
              Send a test notification
            </Button>
          )}
          <p className="xs muted">Achievements, records and sync messages appear under the bell in the app. They are never sent anywhere else.</p>
        </div>
      </Card>
    </div>
  );
}
