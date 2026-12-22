'use client';
import { AnimatePresence, motion } from 'motion/react';
import styles from './Thread.module.css';

const HEIGHTS = [26, 26, 21, 17, 13];
const FILL = ['var(--orange)', 'var(--red)', 'var(--orange)', 'var(--muted)', 'var(--muted)'];

/** A barbell that carries one pair of plates per set of records the coach has read. */
export default function Barbell({ plates = 0, lifting = false, width = 132 }) {
  const list = HEIGHTS.slice(0, Math.min(plates, HEIGHTS.length));
  return (
    <svg className={`${styles.barbell} ${lifting ? styles.lifting : ''}`} viewBox="0 0 132 30" width={width} height={(width * 30) / 132} aria-hidden>
      <rect x="4" y="13.6" width="124" height="2.8" rx="1.4" fill="var(--faint)" />
      <rect x="38" y="10.5" width="3" height="9" rx="1.2" fill="var(--muted)" />
      <rect x="91" y="10.5" width="3" height="9" rx="1.2" fill="var(--muted)" />
      <AnimatePresence>
        {list.map((h, i) =>
          [-1, 1].map((side) => (
            <motion.rect
              key={`${side}${i}`}
              x={side < 0 ? 31.5 - i * 6.6 : 95 + i * 6.6}
              y={15 - h / 2}
              width="5.4"
              height={h}
              rx="1.8"
              fill={FILL[i]}
              initial={{ x: side * 24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: side * 24, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 26 }}
            />
          ))
        )}
      </AnimatePresence>
    </svg>
  );
}
