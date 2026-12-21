'use client';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Timer, Plus, Minus, SkipForward, Maximize2, X } from 'lucide-react';
import { ProgressRing } from '@/components/ui/Motion';
import { beep, vibrate } from '@/lib/client/media';
import { restOverInBackground } from '@/lib/client/push';
import { fmtClock } from '@/lib/dates';
import styles from './workout.module.css';

export const REST_PRESETS = [30, 60, 90, 120, 180];

/**
 * Rest timer driven by an absolute end time, so it survives reloads and keeps counting
 * while the phone is locked. Collapsed it floats as a pill; tapped it fills the screen.
 */
/** Timestamp `sec` seconds from now (only called from event handlers). */
const msFromNow = (sec) => Date.now() + sec * 1000;

export default function RestTimer({ rest, onChange, sound = true, vibration = true }) {
  const [now, setNow] = useState(() => Date.now());
  const [expanded, setExpanded] = useState(false);
  const fired = useRef(null);
  // The parent passes a new onChange on every render; keep the latest one without
  // restarting the auto-dismiss below (which would cancel it for good).
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    if (!rest) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [rest]);

  const left = rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0;
  const done = rest && left === 0;

  // `rest` is a fresh copy after every workout update, so key this on its end time.
  const endsAt = rest?.endsAt;
  useEffect(() => {
    if (!done) return;
    if (fired.current !== endsAt) {
      fired.current = endsAt;
      if (document.visibilityState === 'hidden') restOverInBackground(endsAt);
      // Reopening the app long after the rest ended is not news; stay quiet.
      if (Date.now() - endsAt < 3000) {
        if (sound) beep();
        if (vibration) vibrate([180, 90, 180]);
      }
    }
    const t = setTimeout(() => onChangeRef.current(null), 2500);
    return () => clearTimeout(t);
  }, [done, endsAt, sound, vibration]);

  const adjust = (sec) => {
    if (!rest) return;
    const endsAt = Math.max(msFromNow(1), rest.endsAt + sec * 1000);
    onChange({ ...rest, endsAt, duration: Math.max(5, rest.duration + sec) });
  };
  const start = (sec) => onChange({ endsAt: msFromNow(sec), duration: sec, label: rest?.label || 'Rest' });

  return (
    <>
      <AnimatePresence>
        {rest && !expanded && (
          <motion.button
            type="button"
            className={`${styles.restPill} ${done ? styles.restDone : ''}`}
            onClick={() => setExpanded(true)}
            initial={{ y: 60, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 60, opacity: 0, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            aria-label={`Rest timer, ${left} seconds left. Open controls`}
          >
            <span className={styles.restFill} style={{ transform: `scaleX(${rest.duration ? left / rest.duration : 0})` }} aria-hidden />
            <Timer size={16} aria-hidden />
            <span className={styles.restTime}>{done ? 'Go' : fmtClock(left)}</span>
            <span className={styles.restLabel}>{done ? 'Rest over' : rest.label}</span>
            <span
              role="button"
              tabIndex={0}
              className={styles.restMini}
              onClick={(e) => {
                e.stopPropagation();
                adjust(15);
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.stopPropagation(), adjust(15))}
              aria-label="Add 15 seconds"
            >
              +15
            </span>
            <span
              role="button"
              tabIndex={0}
              className={styles.restMini}
              onClick={(e) => {
                e.stopPropagation();
                onChange(null);
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.stopPropagation(), onChange(null))}
              aria-label="Skip rest"
            >
              <SkipForward size={14} />
            </span>
            <Maximize2 size={14} className="faint" aria-hidden />
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {expanded && (
          <motion.div className={styles.restFull} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-label="Rest timer">
            <button type="button" className={styles.restClose} onClick={() => setExpanded(false)} aria-label="Minimise timer">
              <X size={20} />
            </button>
            <span className="eyebrow">{rest ? (done ? 'Rest over' : rest.label) : 'Rest timer'}</span>
            <ProgressRing value={rest ? left : 0} max={rest?.duration || 1} size={240} stroke={14}>
              <span className={styles.restBig}>{rest ? (done ? 'GO' : fmtClock(left)) : '0:00'}</span>
            </ProgressRing>
            <div className="row">
              <button type="button" className={styles.restAdj} onClick={() => adjust(-15)} disabled={!rest} aria-label="Remove 15 seconds">
                <Minus size={18} /> 15s
              </button>
              <button type="button" className={styles.restAdj} onClick={() => adjust(15)} disabled={!rest} aria-label="Add 15 seconds">
                <Plus size={18} /> 15s
              </button>
            </div>
            <div className={styles.restPresets}>
              {REST_PRESETS.map((s) => (
                <button key={s} type="button" className="chip" onClick={() => start(s)}>
                  {s < 60 ? `${s}s` : `${s / 60} min`}
                </button>
              ))}
            </div>
            <div className="row">
              {rest && (
                <button type="button" className="btn btn-glass" onClick={() => onChange(null)}>
                  <SkipForward size={16} /> Skip rest
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={() => setExpanded(false)}>
                Back to workout
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
