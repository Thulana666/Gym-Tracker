'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CheckDraw } from '@/components/ui/Motion';
import { useToast } from '@/components/ui/Toast';
import { decideProposal, isPast } from '@/lib/client/coach';
import { invalidate } from '@/lib/client/useApi';
import styles from './Thread.module.css';

const WHERE = {
  move_workout: ['/history', 'Open calendar'],
  rest_day: ['/history', 'Open calendar'],
  change_sets: ['/program', 'Open programme'],
  use_weight: ['/progress?tab=overload', 'Open next weights'],
};

/** A change the coach suggests. Nothing happens to the plan until Approve is pressed here. */
export default function Proposal({ chatId, proposal: p, onDecided }) {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const [problem, setProblem] = useState('');
  const past = p.status === 'open' && isPast(p);
  const decide = async (status) => {
    setBusy(status);
    setProblem('');
    try {
      await decideProposal(chatId, p, status);
      onDecided(p._id, status);
      if (status === 'applied') {
        toast.success('Plan updated');
        ['/api/coach/insights', '/api/dashboard', '/api/workouts/prefill'].forEach(invalidate);
      }
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusy(null);
    }
  };
  const [href, label] = WHERE[p.kind] || WHERE.change_sets;
  return (
    <section className={`${styles.proposal} ${styles[p.status] || ''}`} aria-label={`Suggested change: ${p.title}`}>
      <span className="badge badge-orange">Suggested change</span>
      <h4>{p.title}</h4>
      <div className={styles.swap}>
        <span>{p.before}</span>
        <ArrowRight size={16} aria-label="becomes" />
        <strong>{p.after}</strong>
      </div>
      <p className="small">{p.reason}</p>
      {p.note && <p className="xs muted">{p.note}</p>}
      {problem && (
        <p className="error-text" role="alert">
          {problem}
        </p>
      )}
      {p.status === 'applied' ? (
        <p className={styles.decided}>
          <CheckDraw size={16} color="var(--green)" /> Approved and saved. <Link href={href}>{label}</Link>
        </p>
      ) : p.status === 'dismissed' ? (
        <p className={styles.decided}>Not now. Your plan stays as it is.</p>
      ) : past ? (
        <p className={styles.decided}>That day has passed, so this can no longer be used.</p>
      ) : (
        <div className={styles.decide}>
          <Button variant="primary" size="sm" icon={Check} loading={busy === 'applied'} disabled={!!busy} onClick={() => decide('applied')}>
            Approve
          </Button>
          <Button variant="ghost" size="sm" loading={busy === 'dismissed'} disabled={!!busy} onClick={() => decide('dismissed')}>
            Not now
          </Button>
        </div>
      )}
    </section>
  );
}
