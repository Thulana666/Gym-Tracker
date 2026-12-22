'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { Input } from '@/components/ui/Form';
import { Button } from '@/components/ui/Button';
import { post, get } from '@/lib/client/api';
import { clearApiCache } from '@/lib/client/useApi';
import { claimDevice } from '@/lib/client/owner';
import { formatCode } from '@/lib/invites';
import PasswordInput from '../PasswordInput';
import styles from '../auth.module.css';

const INVITE_DEAD = 'This invite has expired or been used already. Ask for a new one.';

function validate(f, needsInvite) {
  const e = {};
  if (needsInvite && !f.invite.trim()) e.invite = 'Enter your invite code.';
  if (!f.name.trim()) e.name = 'Enter your name.';
  if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email address.';
  if (f.password.length < 10) e.password = 'Use at least 10 characters.';
  else if (!/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) e.password = 'Include at least one letter and one number.';
  if (f.confirm !== f.password) e.confirm = 'Passwords do not match.';
  return e;
}

export default function RegisterForm() {
  // An invite link carries its code: /register?invite=ABCDE-23456
  const linked = useSearchParams().get('invite') || '';
  const [status, setStatus] = useState(null);
  const [form, setForm] = useState({ invite: formatCode(linked), name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    get(`/api/auth/status${linked ? `?invite=${encodeURIComponent(linked)}` : ''}`)
      .then((d) => {
        setStatus(d);
        if (!d.registrationOpen && d.inviteWorks === false) setErrors({ invite: INVITE_DEAD });
      })
      .catch(() => setStatus({}));
  }, [linked]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const v = validate(form, status?.registrationOpen === false);
    setErrors(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    setError('');
    try {
      const res = await post('/api/auth/register', { invite: form.invite.trim(), name: form.name.trim(), email: form.email.trim(), password: form.password });
      claimDevice(res.userId);
      clearApiCache();
      window.location.assign('/onboarding');
    } catch (err) {
      if (err.status === 403) setErrors({ invite: err.message });
      else setError(err.message);
      setBusy(false);
    }
  };

  const intro = !status
    ? 'Your own programme, workouts and progress.'
    : status.firstAccount
      ? 'This first account owns the app. You can invite other people from Settings.'
      : status.registrationOpen
        ? 'Your own programme, workouts and progress.'
        : 'You need an invite code from the person who runs this app.';

  return (
    <div className={`${styles.card} glass`}>
      <h1>Create your account</h1>
      <p className="muted small">{intro}</p>
      <form className={styles.form} onSubmit={submit} noValidate>
        {status && !status.registrationOpen && (
          <Input
            label="Invite code"
            placeholder="ABCDE-23456"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={20}
            value={form.invite}
            onChange={set('invite')}
            onBlur={() => setForm((f) => ({ ...f, invite: formatCode(f.invite) }))}
            error={errors.invite}
          />
        )}
        <Input label="Name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} />
        <Input label="Email" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={set('email')} error={errors.email} />
        <PasswordInput
          label="Password"
          autoComplete="new-password"
          value={form.password}
          onChange={set('password')}
          error={errors.password}
          hint={!errors.password ? 'At least 10 characters with a letter and a number.' : undefined}
        />
        <PasswordInput label="Confirm password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" size="lg" block loading={busy} icon={UserPlus}>
          Create account
        </Button>
      </form>
      <p className={styles.alt}>
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
    </div>
  );
}
