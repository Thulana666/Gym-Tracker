'use client';
import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Field } from '@/components/ui/Form';
import styles from './auth.module.css';

export default function PasswordInput({ label, hint, error, id, ...props }) {
  const [show, setShow] = useState(false);
  const auto = useId();
  const inputId = id || auto;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={inputId}>
      <div className={styles.pwWrap}>
        <input
          id={inputId}
          type={show ? 'text' : 'password'}
          className="input"
          style={{ paddingRight: 44 }}
          aria-invalid={error ? 'true' : undefined}
          {...props}
        />
        <button type="button" className={styles.eye} onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </Field>
  );
}
