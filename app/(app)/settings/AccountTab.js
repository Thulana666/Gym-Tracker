'use client';
import { useState } from 'react';
import { KeyRound, LogOut, MonitorSmartphone, Trash2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Form';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/components/app/ProfileContext';
import PasswordInput from '@/app/(auth)/PasswordInput';
import { api, post } from '@/lib/client/api';
import { clearApiCache } from '@/lib/client/useApi';
import { outboxItems } from '@/lib/client/outbox';
import { loadActive, clearActive } from '@/lib/client/activeWorkout';
import { clearCachedPages } from '@/lib/client/pwa';
import { releaseDevice } from '@/lib/client/owner';
import { forgetPush } from '@/lib/client/push';
import InvitesCard from './InvitesCard';
import styles from './settings.module.css';

/** Removes personal data cached on this device. Theme and sidebar preferences stay. */
function clearDeviceData() {
  clearApiCache();
  clearActive();
  clearCachedPages();
  releaseDevice();
  for (const k of ['t666:outbox:v1', 't666:last-summary:v1', 't666:prefill-warmed']) localStorage.removeItem(k);
}

function PasswordCard() {
  const toast = useToast();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!f.current) errs.current = 'Enter your current password';
    if (f.next.length < 10) errs.next = 'At least 10 characters';
    else if (f.next === f.current) errs.next = 'Choose a different password';
    if (f.confirm !== f.next) errs.confirm = 'Passwords do not match';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await post('/api/auth/password', { currentPassword: f.current, newPassword: f.next });
      setF({ current: '', next: '', confirm: '' });
      toast.success('Password changed. Other devices have been signed out.');
    } catch (err) {
      if (/current password/i.test(err.message)) setErrors({ current: err.message });
      else toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Password" icon={KeyRound}>
      <form className="stack" onSubmit={submit} noValidate>
        <div className={styles.grid3}>
          <PasswordInput label="Current password" value={f.current} onChange={set('current')} error={errors.current} autoComplete="current-password" />
          <PasswordInput label="New password" value={f.next} onChange={set('next')} error={errors.next} autoComplete="new-password" hint="At least 10 characters" />
          <PasswordInput label="Repeat new password" value={f.confirm} onChange={set('confirm')} error={errors.confirm} autoComplete="new-password" />
        </div>
        <Button type="submit" variant="glass" loading={busy} style={{ justifySelf: 'start' }}>
          Change password
        </Button>
      </form>
    </Card>
  );
}

function DeleteAccount({ open, onClose }) {
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await api('/api/account', { method: 'DELETE', body: { password, confirm } });
      await forgetPush();
      clearDeviceData();
      window.location.href = '/register';
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onClose}
      title="Delete account"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Keep my account
          </Button>
          <Button variant="danger" icon={Trash2} loading={busy} disabled={!password || confirm !== 'DELETE'} onClick={go}>
            Delete everything
          </Button>
        </>
      }
    >
      <div className="stack">
        <p className="small">
          This permanently deletes your account, every workout, measurement, photo, nutrition and recovery entry, and your programme. It cannot be undone. Download a backup first if you might want the data later.
        </p>
        <PasswordInput label="Password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        <Input label="Type DELETE to confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" autoCapitalize="characters" />
      </div>
    </Modal>
  );
}

export default function AccountTab() {
  const toast = useToast();
  const { email } = useProfile();
  const [signOut, setSignOut] = useState(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const ask = (everywhere) => {
    const pending = outboxItems().length;
    const active = !!loadActive();
    setSignOut({ everywhere, pending, active });
  };
  const doSignOut = async () => {
    setBusy(true);
    try {
      await forgetPush(); // needs the session, so before signing out
      await post(signOut.everywhere ? '/api/auth/logout-all' : '/api/auth/logout');
      clearDeviceData();
      window.location.href = '/login';
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  };
  const warnings = signOut
    ? [
        signOut.active && 'The unfinished workout on this device will be discarded.',
        signOut.pending && `${signOut.pending} change${signOut.pending === 1 ? '' : 's'} saved offline ha${signOut.pending === 1 ? 's' : 've'} not uploaded yet and will be lost.`,
      ].filter(Boolean)
    : [];

  return (
    <div className="stack-lg">
      <Card title="Signed in as">
        <p className="small">{email}</p>
      </Card>
      <InvitesCard />
      <PasswordCard />
      <Card title="Sessions" icon={MonitorSmartphone}>
        <div className="stack">
          <div className="between" style={{ gap: 12, flexWrap: 'wrap' }}>
            <div>
              <span className="small">Sign out of this device</span>
              <span className="xs muted" style={{ display: 'block' }}>
                Also clears the data cached here for offline use.
              </span>
            </div>
            <Button variant="ghost" icon={LogOut} onClick={() => ask(false)}>
              Sign out
            </Button>
          </div>
          <div className="between" style={{ gap: 12, flexWrap: 'wrap' }}>
            <div>
              <span className="small">Sign out everywhere</span>
              <span className="xs muted" style={{ display: 'block' }}>
                Ends every session on every device, including this one, and disconnects phones linked with 666 Sync.
              </span>
            </div>
            <Button variant="ghost" icon={LogOut} onClick={() => ask(true)}>
              Sign out everywhere
            </Button>
          </div>
        </div>
      </Card>
      <Card title="Delete account" className={styles.danger}>
        <div className="between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <span className="small muted">Permanently remove your account and all of its data.</span>
          <Button variant="danger" icon={Trash2} onClick={() => setDeleting(true)}>
            Delete account
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={!!signOut}
        onClose={() => setSignOut(null)}
        onConfirm={doSignOut}
        loading={busy}
        danger={warnings.length > 0}
        title={signOut?.everywhere ? 'Sign out on every device?' : 'Sign out?'}
        message={warnings.length ? warnings.join(' ') : signOut?.everywhere ? 'You will need your password to sign in again on each device.' : 'You can sign back in with your email and password.'}
        confirmLabel={signOut?.everywhere ? 'Sign out everywhere' : 'Sign out'}
      />
      {deleting && <DeleteAccount open onClose={() => setDeleting(false)} />}
    </div>
  );
}
