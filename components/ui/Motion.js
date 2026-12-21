'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { animate, motion, useInView } from 'motion/react';
import styles from './Motion.module.css';

const cx = (...c) => c.filter(Boolean).join(' ');
const motionLevel = () => (typeof document === 'undefined' ? 'full' : document.documentElement.dataset.motion || 'full');
const reduced = () =>
  motionLevel() !== 'full' || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

const DIGITS = '0123456789'.split('');

/** Odometer: each digit rolls on its own strip when the value changes. */
export function Odometer({ value, decimals = 0, className, prefix = '', suffix = '' }) {
  const valid = value != null && Number.isFinite(Number(value));
  const str = valid ? Number(value).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : '—';
  const [shown, setShown] = useState(() => str.replace(/\d/g, '0'));
  useEffect(() => {
    if (reduced()) return setShown(str);
    const id = requestAnimationFrame(() => setShown(str));
    return () => cancelAnimationFrame(id);
  }, [str]);
  return (
    <span className={cx(styles.odo, className)} aria-label={`${prefix}${str}${suffix}`}>
      <span aria-hidden className={styles.odoInner}>
        {prefix}
        {shown.split('').map((ch, i) =>
          /\d/.test(ch) ? (
            <span className={styles.digit} key={shown.length - i}>
              <span className={styles.strip} style={{ transform: `translateY(-${Number(ch) * 10}%)` }}>
                {DIGITS.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </span>
            </span>
          ) : (
            <span key={`c${shown.length - i}`}>{ch}</span>
          )
        )}
        {suffix}
      </span>
    </span>
  );
}

/** Smooth count-up for decimals (counter roll). */
export function CountUp({ value, decimals = 0, duration = 0.9, className }) {
  const ref = useRef(null);
  const prev = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || value == null) return;
    const fmt = (v) => Number(v).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    if (reduced()) {
      el.textContent = fmt(value);
      prev.current = value;
      return;
    }
    const controls = animate(prev.current, value, { duration, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => (el.textContent = fmt(v)) });
    prev.current = value;
    return () => controls.stop();
  }, [value, decimals, duration]);
  return (
    <span ref={ref} className={cx('num', className)}>
      {value == null ? '—' : Number(value).toLocaleString('en-US', { maximumFractionDigits: decimals })}
    </span>
  );
}

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=';

/** Text decode/scramble reveal, used for page titles. Runs once per text change. */
export function ScrambleText({ text, className, as: Tag = 'span', duration = 520 }) {
  const [out, setOut] = useState(text);
  useEffect(() => {
    if (reduced()) return setOut(text);
    let frame;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const reveal = Math.floor(p * text.length);
      setOut(
        text
          .split('')
          .map((ch, i) => (i < reveal || ch === ' ' ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
          .join('')
      );
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [text, duration]);
  return (
    <Tag className={className} aria-label={text}>
      <span aria-hidden>{out}</span>
    </Tag>
  );
}

/** Circular progress ring with the brand gradient. */
export function ProgressRing({ value = 0, max = 100, size = 120, stroke = 10, children, color, track, className }) {
  const id = useId();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, max ? value / max : 0));
  return (
    <div className={cx(styles.ring, className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ff5a1f" />
            <stop offset="100%" stopColor="#ff3030" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track || 'var(--surface-3)'} strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color || `url(#g${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ duration: reduced() ? 0 : 1, ease: [0.22, 1, 0.36, 1] }}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      {children && <div className={styles.ringCenter}>{children}</div>}
    </div>
  );
}

/** Checkmark that draws itself (completed sets / workouts). */
export function CheckDraw({ size = 20, color = 'currentColor', strokeWidth = 3 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <motion.path
        d="M4 12.5l5 5L20 6.5"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
      />
    </svg>
  );
}

/** Scroll-triggered reveal for dashboard sections; children stagger in once. */
export function Reveal({ children, className, delay = 0, as = 'div' }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const Comp = motion[as] || motion.div;
  return (
    <Comp
      ref={ref}
      className={className}
      initial={{ opacity: 0, y: 16 }}
      animate={inView ? { opacity: 1, y: 0 } : undefined}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </Comp>
  );
}

export const staggerParent = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } };
export const staggerChild = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } },
};
