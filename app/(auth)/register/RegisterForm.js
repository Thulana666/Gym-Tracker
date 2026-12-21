'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { UserPlus, Lock } from 'lucide-react';
import { Input } from '@/components/ui/Form';
import { Button } from '@/components/ui/Button';
import { post, get } from '@/lib/client/api';
import { clearApiCache } from '@/lib/client/useApi';
import { claimDevice } from '@/lib/client/owner';
import PasswordInput from '../PasswordInput';
import styles from '../auth.module.css';

function validate(f) {
  const e = {};
  if (!f.name.trim()) e.name = 'Enter your name.';
  if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email address.';
  if (f.password.length < 10) e.password = 'Use at least 10 characters.';
  else if (!/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) e.password = 'Include at least one letter and one number.';
  if (f.confirm !== f.password) e.confirm = 'Passwords do not match.';
  return e;
}

export default function RegisterForm() {
  const [status, setStatus] = useState(null);
  const [form, setForm] = useState({ name: 'Thulana De Silva', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    get('/api/auth/status')
      .then((d) => setStatus(d.registrationOpen))
      .catch(() => setStatus(true));
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const v = validate(form);
    setErrors(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    setError('');
    try {
      const res = await post('/api/auth/register', { name: form.name.trim(), email: form.email.trim(), password: form.password });
      claimDevice(res.userId);
      clearApiCache();
      window.location.assign('/onboarding');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  if (status === false)
    return (
      <div className={`${styles.card} glass`}>
        <span className="empty-icon" style={{ marginBottom: 16 }}>
          <Lock size={20} />
        </span>
        <h1>Registration closed</h1>
        <p className="muted small">This is a personal app and its account already exists. Sign in instead.</p>
        <div style={{ marginTop: 20 }}>
          <Link href="/login" className="btn btn-primary btn-block">
            Go to sign in
          </Link>
        </div>
      </div>
    );

  return (
    <div className={`${styles.card} glass`}>
      <h1>Create your account</h1>
      <p className="muted small">One account. Once it exists, sign-up closes.</p>
      <form className={styles.form} onSubmit={submit} noValidate>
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
        Already have it? <Link href="/login">Sign in</Link>
      </p>
    </div>
  );
}
