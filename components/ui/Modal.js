'use client';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { X } from 'lucide-react';
import styles from './Modal.module.css';
import { Button } from './Button';

function useLockScroll(open) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);
}

/**
 * Frosted-glass dialog. On phones it becomes a bottom sheet (drag down to dismiss).
 * Escape closes; focus moves into the dialog and returns afterwards. `quietOnTouch` keeps the
 * phone keyboard closed until a field is tapped, for dialogs that start with something to read or pick.
 */
export function Modal({ open, onClose, title, children, footer, size = 'md', sheet = true, dismissible = true, quietOnTouch = false }) {
  const id = useId();
  const panel = useRef(null);
  const lastFocus = useRef(null);
  const drag = useDragControls();
  const startDrag = (e) => sheet && dismissible && e.pointerType !== 'mouse' && drag.start(e);
  // Callers usually pass a new onClose arrow on every render. Read it through a ref so the
  // effect below runs only when the dialog opens or closes: re-running it on each keystroke
  // moved focus out of the dialog and back, which closed and reopened phone keyboards.
  const latest = useRef({ onClose, dismissible, quietOnTouch });
  useEffect(() => {
    latest.current = { onClose, dismissible, quietOnTouch };
  });
  useLockScroll(open);
  useEffect(() => {
    if (!open) return;
    lastFocus.current = document.activeElement;
    const t = setTimeout(() => {
      // Leave focus alone if the user already tapped into a field.
      if (panel.current?.contains(document.activeElement)) return;
      const quiet = latest.current.quietOnTouch && window.matchMedia('(pointer: coarse)').matches;
      const el = quiet ? null : panel.current?.querySelector('[autofocus], input, select, textarea, button:not([data-close])');
      (el || panel.current)?.focus?.();
    }, 60);
    // With one dialog on top of another, Escape closes the top one only.
    const onTop = () => [...document.querySelectorAll('[role="dialog"]')].pop() === panel.current;
    const onKey = (e) => e.key === 'Escape' && latest.current.dismissible && onTop() && latest.current.onClose?.();
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
      lastFocus.current?.focus?.();
    };
  }, [open]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className={styles.root} role="presentation">
          <motion.div
            className={styles.backdrop}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => dismissible && onClose?.()}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? `${id}-t` : undefined}
            tabIndex={-1}
            className={`${styles.panel} ${styles[size]} ${sheet ? styles.sheet : ''}`}
            initial={{ opacity: 0, y: 40, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            drag={sheet && dismissible ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            dragListener={false}
            dragControls={drag}
            onDragEnd={(_, info) => info.offset.y > 120 && onClose?.()}
          >
            {sheet && <div className={styles.grabber} aria-hidden onPointerDown={startDrag} />}
            {(title || dismissible) && (
              <header className={styles.head} onPointerDown={startDrag}>
                {title && (
                  <h2 id={`${id}-t`} className={styles.title}>
                    {title}
                  </h2>
                )}
                {dismissible && (
                  <button type="button" data-close className={styles.close} onClick={onClose} aria-label="Close">
                    <X size={18} />
                  </button>
                )}
              </header>
            )}
            <div className={styles.body}>{children}</div>
            {footer && <footer className={styles.foot}>{footer}</footer>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title = 'Are you sure?', message, confirmLabel = 'Confirm', danger, loading }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message && <p className="muted">{message}</p>}
    </Modal>
  );
}
