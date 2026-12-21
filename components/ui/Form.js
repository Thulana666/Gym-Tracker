'use client';
import { useId } from 'react';
import { motion } from 'motion/react';
import { Minus, Plus } from 'lucide-react';
import styles from './Form.module.css';

const cx = (...c) => c.filter(Boolean).join(' ');

export function Field({ label, hint, error, children, className, htmlFor }) {
  return (
    <div className={cx('field', className)}>
      {label && (
        <label className="label" htmlFor={htmlFor}>
          {label}
        </label>
      )}
      {children}
      {error ? <span className="error-text">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function Input({ label, hint, error, suffix, className, id, ...props }) {
  const auto = useId();
  const inputId = id || auto;
  const input = <input id={inputId} className={cx('input', className)} aria-invalid={error ? 'true' : undefined} {...props} />;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={inputId}>
      {suffix ? (
        <div className="input-group">
          {input}
          <span className="input-suffix">{suffix}</span>
        </div>
      ) : (
        input
      )}
    </Field>
  );
}

/** Decimal input that opens the numeric keypad on phones. Emits strings ('' = empty). */
export function NumberInput({ value, onChange, decimal = true, ...props }) {
  return (
    <Input
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      pattern={decimal ? '[0-9]*[.,]?[0-9]*' : '[0-9]*'}
      autoComplete="off"
      value={value ?? ''}
      onChange={(e) => onChange?.(e.target.value.replace(',', '.').replace(/[^0-9.]/g, ''))}
      {...props}
    />
  );
}

export function Select({ label, hint, error, options, className, id, ...props }) {
  const auto = useId();
  const selId = id || auto;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={selId}>
      <select id={selId} className={cx('select', className)} {...props}>
        {options.map((o) => (
          <option key={o.value ?? o.key} value={o.value ?? o.key}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function Textarea({ label, hint, error, className, id, ...props }) {
  const auto = useId();
  const tId = id || auto;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={tId}>
      <textarea id={tId} className={cx('textarea', className)} {...props} />
    </Field>
  );
}

/** iOS-style switch with a squash on press. */
export function Toggle({ checked, onChange, label, description, disabled }) {
  const id = useId();
  return (
    <label className={styles.toggleRow} htmlFor={id}>
      <span className={styles.toggleText}>
        <span>{label}</span>
        {description && <span className="hint">{description}</span>}
      </span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={!!checked}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={cx(styles.toggle, checked && styles.on)}
      >
        <motion.span
          className={styles.knob}
          layout
          transition={{ type: 'spring', stiffness: 600, damping: 32 }}
          whileTap={{ scaleX: 1.25, scaleY: 0.85 }}
        />
      </button>
    </label>
  );
}

/** Segmented control; the active pill glides between options (shared layout animation). */
export function Segmented({ options, value, onChange, size, className, ariaLabel, block }) {
  const group = useId();
  return (
    <div className={cx(styles.seg, size === 'sm' && styles.segSm, block && styles.segBlock, className)} role="tablist" aria-label={ariaLabel}>
      {options.map((o) => {
        const key = o.value ?? o.key;
        const active = key === value;
        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={active}
            className={cx(styles.segBtn, active && styles.segActive)}
            onClick={() => onChange?.(key)}
          >
            {active && <motion.span layoutId={`seg-${group}`} className={styles.segPill} transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className={styles.segLabel}>
              {o.icon && <o.icon size={15} aria-hidden />}
              {o.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Large +/− stepper for one-handed adjustments in the gym. */
export function Stepper({ value, onChange, step = 1, min = 0, max = 9999, format = (v) => v, label }) {
  const n = Number(value) || 0;
  const set = (v) => onChange?.(Math.min(max, Math.max(min, Math.round(v * 100) / 100)));
  return (
    <div className={styles.stepper} aria-label={label}>
      <button type="button" onClick={() => set(n - step)} aria-label={`Decrease ${label || ''}`}>
        <Minus size={18} />
      </button>
      <span className="num">{format(n)}</span>
      <button type="button" onClick={() => set(n + step)} aria-label={`Increase ${label || ''}`}>
        <Plus size={18} />
      </button>
    </div>
  );
}

/** 1–5 rating buttons (recovery check-in). */
export function Rating({ value, onChange, low, high, label }) {
  return (
    <div className={styles.rating}>
      <div className="between">
        <span className="label">{label}</span>
        <span className="xs muted">
          {low} → {high}
        </span>
      </div>
      <div className={styles.ratingRow} role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            className={cx(styles.ratingBtn, value === n && styles.ratingOn)}
            onClick={() => onChange?.(value === n ? null : n)}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}
