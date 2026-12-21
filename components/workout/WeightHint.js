import { weightHint } from '@/lib/constants';

/**
 * One line telling the athlete what number goes in the weight box, e.g. "Weight: one dumbbell".
 * Supersets get a hint per exercise, lettered like the set rows.
 */
export default function WeightHint({ exercises, label = 'Weight:', className = 'xs muted' }) {
  const list = exercises.filter(Boolean);
  const items = list.map((x, i) => ({ letter: list.length > 1 ? 'ABCD'[i] : '', text: weightHint(x) })).filter((x) => x.text);
  if (!items.length) return null;
  return (
    <span className={className}>
      {label}{' '}
      {items.map((x, i) => (
        <span key={i}>
          {i > 0 && ' · '}
          {x.letter && <b>{x.letter} </b>}
          {x.text}
        </span>
      ))}
    </span>
  );
}
