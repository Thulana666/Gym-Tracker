'use client';
import { useEffect, useState } from 'react';
import styles from './LoadingScreen.module.css';

const cx = (...c) => c.filter(Boolean).join(' ');
const OPENED_KEY = 't666:opened';
const BAR_LOADED_MS = 1000; // the plates are on; keep in step with the CSS
const MAX_WAIT_MS = 5000; // after this the pages' own placeholders take over
const LEAVE_MS = 320;

// Pages that read the address bar are drawn a moment after the frame around them, and until then
// React leaves a <template> in their place. Placeholders for data on its way are `aria-busy`.
const pageReady = () => !!document.querySelector('[data-page] > :not(template)') && !document.querySelector('[data-page] [aria-busy="true"]');

let finished = false; // once per page load, not each time this layout mounts

/** On the first open, let the bar finish loading instead of flashing past. Never mid-workout. */
function earliestEnd() {
  let reopened = false;
  try {
    reopened = sessionStorage.getItem(OPENED_KEY) === '1';
    sessionStorage.setItem(OPENED_KEY, '1');
  } catch {}
  if (reopened || window.location.pathname.startsWith('/workout/live')) return 0;
  const painted = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? performance.now();
  return painted + BAR_LOADED_MS;
}

/**
 * Covers the app from the first paint until the first page has something to show. It is part of
 * the server's HTML and animated by CSS alone, so it runs before any JavaScript has arrived.
 */
export default function LoadingScreen() {
  const [phase, setPhase] = useState(() => (finished ? 'gone' : 'on'));

  useEffect(() => {
    if (phase === 'gone') return;
    if (phase === 'leaving') {
      const id = setTimeout(() => setPhase('gone'), LEAVE_MS);
      return () => clearTimeout(id);
    }
    const earliest = earliestEnd();
    const latest = performance.now() + MAX_WAIT_MS;
    let quiet = 0; // ready checks in a row: one part of a page can call up the next
    const id = setInterval(() => {
      const now = performance.now();
      quiet = pageReady() ? quiet + 1 : 0;
      if (now < latest && (quiet < 2 || now < earliest)) return;
      clearInterval(id);
      finished = true;
      setPhase('leaving');
    }, 50);
    return () => clearInterval(id);
  }, [phase]);

  if (phase === 'gone') return null;
  return (
    <div className={cx(styles.screen, phase === 'leaving' && styles.leaving)} aria-hidden={phase === 'leaving' || undefined} data-loading-screen>
      <div className={styles.logo}>
        <img src="/icons/logo-384.webp" alt="666 Fitness" width={168} height={168} fetchPriority="high" />
        <span className={styles.glint} aria-hidden />
      </div>
      <div className={styles.below}>
        <div className={styles.rack} aria-hidden>
          <div className={styles.barbell}>
            <span className={styles.bar} />
            {['left', 'right'].map((side) => (
              <span key={side} className={cx(styles.side, styles[side])}>
                <i className={styles.collar} />
                <i className={cx(styles.plate, styles.big)} />
                <i className={cx(styles.plate, styles.mid)} />
                <i className={cx(styles.plate, styles.small)} />
              </span>
            ))}
          </div>
        </div>
        <p className={styles.still} role="status">
          Loading
        </p>
        <p className={styles.slow}>
          Taking longer than usual. <a href="?">Try again</a>
        </p>
      </div>
    </div>
  );
}
