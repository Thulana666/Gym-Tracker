'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { Input } from '@/components/ui/Form';
import { Button } from '@/components/ui/Button';
import { post, get } from '@/lib/client/api';
import { clearApiCache } from '@/lib/client/useApi';
import { claimDevice } from '@/lib/client/owner';
import PasswordInput from '../PasswordInput';
import styles from '../auth.module.css';

export default function LoginForm() {
  const params = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null); // null until known; false means sign-up needs an invite

  useEffect(() => {
    get('/api/auth/status')
      .then((d) => setOpen(d.registrationOpen))
      .catch(() => {});
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.email || !form.password) return setError('Enter your email and password.');
    setBusy(true);
    setError('');
    try {
      const res = await post('/api/auth/login', form);
      claimDevice(res.userId);
      clearApiCache();
      const next = params.get('next');
      const safe = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
      window.location.assign(res.onboarded ? safe : '/onboarding');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className={`${styles.card} glass`}>
      <h1>Sign in</h1>
      <p className="muted small">Welcome back. Your programme and history are waiting.</p>
      <form className={styles.form} onSubmit={submit} noValidate>
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          required
        />
        <PasswordInput
          label="Password"
          autoComplete="current-password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          required
        />
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" size="lg" block loading={busy} icon={LogIn}>
          Sign in
        </Button>
      </form>
      {open !== null && (
        <p className={styles.alt}>
          {open ? 'First time here?' : 'Have an invite code?'} <Link href="/register">Create your account</Link>
        </p>
      )}
    </div>
  );
}
