'use client';
import dynamic from 'next/dynamic';
import { demoSource } from '@/lib/demo/source';
import styles from './demo.module.css';

// The figure and its movements are only fetched when an exercise is opened.
const DemoPlayer = dynamic(() => import('./DemoPlayer'), {
  ssr: false,
  loading: () => (
    <div className={styles.demo}>
      <div className={styles.stage} aria-hidden />
      <div className={styles.controls} aria-hidden />
    </div>
  ),
});

export default function ExerciseDemo({ ex }) {
  return demoSource(ex) ? <DemoPlayer ex={ex} /> : null;
}
