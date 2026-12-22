import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { fmtNumber } from '@/lib/units';
import styles from './compare.module.css';

/** A signed change with an arrow, so direction never depends on colour alone. */
export default function Delta({ value, unit = '', pct, decimals = 1, same = 'same' }) {
  if (value == null) return null;
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  return (
    <span className={`${styles.delta} ${value > 0 ? styles.up : value < 0 ? styles.down : ''}`}>
      <Icon size={12} aria-hidden />
      {value === 0 ? same : `${value > 0 ? '+' : '−'}${fmtNumber(Math.abs(value), decimals)}${unit ? ` ${unit}` : ''}`}
      {pct != null && value !== 0 && <small>({fmtNumber(Math.abs(pct), 1)}%)</small>}
    </span>
  );
}
