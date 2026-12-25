'use client';
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { loadActive, subscribeActive } from '@/lib/client/activeWorkout';
import { movable } from '@/lib/client/movable';
import { useApi } from '@/lib/client/useApi';
import styles from './CoachButton.module.css';

/** A speech bubble with a loaded dumbbell in it. */
function Mark() {
  return (
    <svg viewBox="0 0 34 34" width="34" height="34" aria-hidden>
      <path
        fill="#fff"
        d="M10 4.5h14A6.5 6.5 0 0 1 30.5 11v7a6.5 6.5 0 0 1-6.5 6.5h-6.6l-5.7 4.7c-.7.55-1.7.08-1.7-.8V24.5A6.5 6.5 0 0 1 3.5 18v-7A6.5 6.5 0 0 1 10 4.5Z"
      />
      <g className={styles.bell}>
        <rect x="12" y="13.4" width="10" height="2.2" />
        <rect className={styles.left} x="10.3" y="9.7" width="2.9" height="9.6" rx="1.2" />
        <rect className={styles.left} x="7.2" y="11.4" width="2.3" height="6.2" rx="1.1" />
        <rect className={styles.right} x="20.8" y="9.7" width="2.9" height="9.6" rx="1.2" />
        <rect className={styles.right} x="24.5" y="11.4" width="2.3" height="6.2" rx="1.1" />
      </g>
    </svg>
  );
}

function Floating() {
  const area = useRef(null);
  const link = useRef(null);
  const training = useSyncExternalStore(subscribeActive, () => !!loadActive(), () => false);
  useLayoutEffect(() => movable(area.current, link.current, 't666:coach-button'), []);
  return (
    <div className={styles.area} data-coach-button ref={area} data-training={training || undefined}>
      <Link href="/coach" ref={link} className={styles.button} draggable={false} aria-label="666 AI Coach" aria-describedby="coach-button-tip">
        <span className={styles.face}>
          <Mark />
        </span>
        <span className={styles.tip} id="coach-button-tip">
          <strong>Ask the coach</strong> Drag or use the arrow keys to move
        </span>
      </Link>
    </div>
  );
}

/** Shortcut to the chat that floats over the dashboard. Only for accounts that can use the chat. */
export default function CoachButton() {
  const { data } = useApi('/api/coach');
  return data?.ready ? <Floating /> : null;
}
