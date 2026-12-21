'use client';
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, AlertTriangle, Info, Trophy, CloudOff } from 'lucide-react';
import styles from './Toast.module.css';

const ToastContext = createContext(null);
const ICONS = { success: CheckCircle2, error: AlertTriangle, info: Info, pr: Trophy, offline: CloudOff };

/** Layered toast stack: newest on top, older toasts scale back behind it. */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((t) => t.filter((x) => x.id !== id));
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
  }, []);

  const push = useCallback(
    (toast) => {
      const id = Math.random().toString(36).slice(2);
      const t = { id, kind: 'info', duration: 3800, ...toast };
      setToasts((list) => [t, ...list].slice(0, 4));
      if (t.duration) timers.current.set(id, setTimeout(() => dismiss(id), t.duration));
      return id;
    },
    [dismiss]
  );

  const api = useMemo(
    () => ({
      show: (title, opts) => push({ title, ...opts }),
      success: (title, opts) => push({ title, kind: 'success', ...opts }),
      error: (title, opts) => push({ title: title?.message || title, kind: 'error', duration: 6000, ...opts }),
      info: (title, opts) => push({ title, kind: 'info', ...opts }),
      pr: (title, opts) => push({ title, kind: 'pr', duration: 5000, ...opts }),
      offline: (title, opts) => push({ title, kind: 'offline', duration: 5000, ...opts }),
      dismiss,
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className={styles.stack} aria-live="polite" aria-atomic="false">
        <AnimatePresence initial={false}>
          {toasts.map((t, i) => {
            const Icon = ICONS[t.kind] || Info;
            return (
              <motion.div
                key={t.id}
                layout
                className={`${styles.toast} ${styles[t.kind]}`}
                initial={{ opacity: 0, y: -24, scale: 0.95 }}
                animate={{ opacity: 1 - i * 0.12, y: i * 10, scale: 1 - i * 0.04, zIndex: 10 - i }}
                exit={{ opacity: 0, y: -16, scale: 0.92, transition: { duration: 0.18 } }}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                style={{ position: i === 0 ? 'relative' : 'absolute', top: 0 }}
                onClick={() => dismiss(t.id)}
                role="status"
              >
                <Icon size={18} className={styles.icon} aria-hidden />
                <div className={styles.text}>
                  <strong>{t.title}</strong>
                  {t.body && <span>{t.body}</span>}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
