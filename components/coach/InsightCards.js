'use client';
import { useId, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, ChevronDown, MessageSquareText } from 'lucide-react';
import { INSIGHT_KIND } from '@/components/app/InsightList';
import { Sparkline } from '@/components/charts/Charts';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import styles from './InsightCards.module.css';

/** Keeps a number and its unit on one line. */
const whole = (v) => v.replace(/(\d) (?=(kg|lb|reps?)\b)/g, '$1\u00a0');

function Bars({ bars }) {
  const top = Math.max(...bars.map((b) => b.direct + b.indirect));
  return (
    <div className={styles.bars}>
      <p className={styles.legend} aria-hidden>
        <span data-k="direct" /> Direct <span data-k="indirect" /> Indirect (estimate)
      </p>
      <dl>
        {bars.map((b) => (
          <div key={b.label}>
            <dt>{b.label}</dt>
            <dd>
              <span className={styles.track} aria-hidden>
                <span data-k="direct" style={{ width: `${(b.direct / top) * 100}%` }} />
                <span data-k="indirect" style={{ width: `${(b.indirect / top) * 100}%` }} />
              </span>
              <span className="num">
                {b.direct}
                <span className="muted"> + {b.indirect}</span>
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function InsightCard({ card: c, start, onAsk, canAsk }) {
  const [open, setOpen] = useState(start);
  const id = useId();
  const [label, tone] = INSIGHT_KIND[c.kind];
  return (
    <motion.li className={styles.card} data-tone={c.tone} layout="position">
      <button type="button" className={styles.head} onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={id}>
        <span className={styles.top}>
          <span className={`badge ${tone}`}>{label}</span>
          <ChevronDown size={16} aria-hidden className={open ? styles.flipped : ''} />
        </span>
        <strong>{c.title}</strong>
        {c.value && (
          <span className={styles.figure}>
            <span className="num">{c.value}</span> <small>{c.unit}</small>
          </span>
        )}
      </button>
      {c.spark && <Sparkline data={c.spark} height={38} />}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={id} className={styles.body} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
            {c.text && <p className="xs muted">{c.text}</p>}
            {c.points && (
              <ul className={styles.points}>
                {c.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
            {c.rows?.length > 0 && (
              <dl className={styles.rows}>
                {c.rows.map((r) => (
                  <div key={r.label}>
                    <dt>{r.label}</dt>
                    <dd className="num">{whole(r.value)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {c.bars && <Bars bars={c.bars} />}
            <div className={styles.actions}>
              {c.ask && (
                <button type="button" onClick={() => onAsk(c.ask)} disabled={!canAsk}>
                  <MessageSquareText size={15} aria-hidden /> {c.askLabel || 'Ask about this'}
                </button>
              )}
              <Link href={c.href}>
                Details <ArrowUpRight size={14} aria-hidden />
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

/** Smart Insights: calculated from the athlete's records, refreshed each time the page opens. */
export default function InsightCards({ data, error, onRetry, onAsk, canAsk }) {
  if (!data) return error ? <ErrorState error={error} onRetry={onRetry} /> : <div className={styles.cards} aria-busy="true">{[92, 120, 92].map((h, i) => <Skeleton key={i} h={h} r={16} />)}</div>;
  if (!data.cards.length)
    return (
      <p className={styles.empty}>
        {data.workouts ? 'There is not enough logged yet to compare. Cards appear here after a few more workouts.' : 'Log your first workout and this fills with your weekly report, strength trends, records and muscle balance.'}
      </p>
    );
  return (
    <ul className={styles.cards}>
      {data.cards.map((c, i) => (
        <InsightCard key={c.id} card={c} start={i === 0} onAsk={onAsk} canAsk={canAsk} />
      ))}
    </ul>
  );
}
