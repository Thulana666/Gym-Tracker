'use client';
import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { CloudOff, RefreshCw, Play } from 'lucide-react';
import styles from './offline.module.css';

const noop = () => () => {};
const hasWorkout = () => {
  try {
    return !!localStorage.getItem('t666:active-workout:v1');
  } catch {
    return false;
  }
};
const queued = () => {
  try {
    return JSON.parse(localStorage.getItem('t666:outbox:v1') || '[]').length;
  } catch {
    return 0;
  }
};

export default function OfflineView() {
  const active = useSyncExternalStore(noop, hasWorkout, () => false);
  const pending = useSyncExternalStore(noop, queued, () => 0);
  return (
    <main className={styles.wrap}>
      <div className={styles.card}>
        <span className={styles.icon} aria-hidden>
          <CloudOff size={26} />
        </span>
        <h1>No connection</h1>
        <p>This page has not been opened on this device yet, so there is no saved copy to show.</p>
        <ul>
          <li>Pages you have visited before still open offline with the data they last loaded.</li>
          <li>A workout in progress keeps saving on this device after every set.</li>
          {pending > 0 && (
            <li>
              {pending} change{pending === 1 ? ' is' : 's are'} waiting and will upload when you are back online.
            </li>
          )}
        </ul>
        <div className={styles.actions}>
          {active && (
            <Link href="/workout/live" className="btn btn-primary">
              <Play size={16} aria-hidden /> Back to the workout
            </Link>
          )}
          <button type="button" className={`btn ${active ? 'btn-ghost' : 'btn-primary'}`} onClick={() => window.location.reload()}>
            <RefreshCw size={16} aria-hidden /> Try again
          </button>
          <Link href="/dashboard" className="btn btn-ghost">
            Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
