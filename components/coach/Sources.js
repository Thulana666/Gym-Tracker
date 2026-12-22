'use client';
import { useId, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import Barbell from './Barbell';
import styles from './Thread.module.css';

/** The records an answer is based on, with the numbers that were read and a way to open them. */
export default function Sources({ sources }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!sources?.length) return null;
  return (
    <div className={styles.sources}>
      <button type="button" className={styles.sourcesToggle} onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={id}>
        <Barbell plates={sources.length} width={62} />
        <span>{`Checked ${sources.length} ${sources.length === 1 ? 'part' : 'parts'} of your log`}</span>
        <ChevronDown size={15} aria-hidden className={open ? styles.flipped : ''} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={id} className={styles.sourcesBody} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
            <ul className={styles.sourceList}>
              {sources.map((s, i) => (
                <li key={i} className={styles.source}>
                  <div className={styles.sourceHead}>
                    <strong>{s.title}</strong>
                    {s.href && (
                      <Link href={s.href} aria-label={`Open ${s.title}`}>
                        Open <ArrowUpRight size={13} aria-hidden />
                      </Link>
                    )}
                  </div>
                  {s.rows?.length > 0 ? (
                    <dl className={styles.facts}>
                      {s.rows.map((r, k) => (
                        <div key={k}>
                          <dt>{r.label}</dt>
                          <dd>{r.value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="xs muted">Nothing is logged here yet.</p>
                  )}
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
