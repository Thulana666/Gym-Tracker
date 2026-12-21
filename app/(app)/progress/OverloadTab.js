'use client';
import { useState } from 'react';
import Link from 'next/link';
import { TrendingUp, Check, X, Undo2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { CardsSkeleton, ErrorState } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import { useApi, invalidate } from '@/lib/client/useApi';
import { post, api } from '@/lib/client/api';
import { useUnits } from '@/components/app/ProfileContext';
import { PROGRESSION_LABEL } from '@/lib/calc/overload';
import { kgToDisplay, round } from '@/lib/units';
import { fmtDate } from '@/lib/dates';
import styles from './progress.module.css';

const ORDER = ['ready', 'confirming', 'stalled', 'below-range', 'building', 'no-data'];
const TONE = { ready: 'badge-green', confirming: 'badge-blue', building: '', stalled: 'badge-amber', 'below-range': 'badge-amber', 'no-data': '' };

/** Status text in the athlete's units (the server message is in kg). */
function explain(a, w, u) {
  const cur = a.currentWeight > 0 ? `${w(a.currentWeight)} ${u}` : 'bodyweight';
  switch (a.status) {
    case 'ready':
      return `Every working set reached ${a.repMax}+ reps at ${cur}. Next: ${w(a.suggestedWeight)} ${u}, building back up from ${a.repMin} reps.`;
    case 'confirming':
      return `Top of the range reached at ${cur}. Repeat it once more before adding weight.`;
    case 'stalled':
      return `Reps at ${cur} have not gone up over the last 3 sessions. Sleep, food and effort are the usual suspects; a different rep target can also help.`;
    case 'below-range':
      return `All sets at ${cur} finished under ${a.repMin} reps. Keep the weight and build reps, or drop slightly if form slipped.`;
    case 'building':
      return `Stay at ${cur} and add reps: aim for ${(a.targets || []).join(' / ')} (range ${a.repMin}–${a.repMax}).`;
    default:
      return 'No working sets logged yet. The first session sets the baseline.';
  }
}

function Item({ it, u, onDecide, busy }) {
  const a = it.analysis;
  const w = (kg) => round(kgToDisplay(kg || 0, u), 1);
  const d = it.decision;
  return (
    <li className={styles.olItem}>
      <div className={styles.olHead}>
        <Link href={`/exercises/${it.exercise._id}`} className={styles.olName}>
          {it.exercise.name}
        </Link>
        <span className={`badge ${TONE[a.status] || ''}`}>{PROGRESSION_LABEL[a.status]}</span>
      </div>
      <p className="xs muted">
        Target {it.block.sets} × {it.block.repMin}–{it.block.repMax}
        {a.lastSets?.length ? ` · last ${fmtDate(a.lastDate)}: ${a.lastSets.map((s) => `${w(s.weightKg)}×${s.reps}`).join(', ')}` : ''}
      </p>
      <p className="small">{explain(a, w, u)}</p>
      {a.status === 'ready' &&
        (d ? (
          <div className={styles.olDecision}>
            {d.status === 'accepted' ? (
              <span className="small">
                <Check size={14} className={styles.ok} aria-hidden /> Accepted: next session starts at <b>{w(d.toWeightKg)} {u}</b>
              </span>
            ) : (
              <span className="small muted">Kept at {w(a.currentWeight)} {u} for now.</span>
            )}
            <Button size="sm" variant="ghost" icon={Undo2} disabled={busy} onClick={() => onDecide(it, null)}>
              Undo
            </Button>
          </div>
        ) : (
          <div className={styles.olDecision}>
            <Button size="sm" variant="primary" icon={TrendingUp} disabled={busy} onClick={() => onDecide(it, 'accepted')}>
              Use {w(a.suggestedWeight)} {u}
            </Button>
            <Button size="sm" variant="ghost" icon={X} disabled={busy} onClick={() => onDecide(it, 'rejected')}>
              Not yet
            </Button>
          </div>
        ))}
    </li>
  );
}

export default function OverloadTab() {
  const toast = useToast();
  const u = useUnits();
  const { data, error, loading, reload } = useApi('/api/progress/overload');
  const [filter, setFilter] = useState('action');
  const [busy, setBusy] = useState(false);

  if (loading) return <CardsSkeleton count={3} h={200} />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  const decide = async (it, status) => {
    const a = it.analysis;
    setBusy(true);
    try {
      if (status) {
        await post('/api/progress/recommendations', { exerciseId: String(it.exercise._id), basedOnSessionId: a.basedOnSessionId, fromWeightKg: a.currentWeight, toWeightKg: a.suggestedWeight, status });
        toast.success(status === 'accepted' ? `${it.exercise.name}: the next workout will suggest the new weight.` : 'Noted. The current weight stays.');
      } else {
        await api(`/api/progress/recommendations?exerciseId=${it.exercise._id}&basedOnSessionId=${a.basedOnSessionId}`, { method: 'DELETE' });
      }
      invalidate('/api/progress');
      invalidate('/api/workouts/prefill');
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const c = data.counts || {};
  const actionable = (s) => ['ready', 'confirming', 'stalled', 'below-range'].includes(s);
  const groups = data.groups
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => filter === 'all' || actionable(i.analysis.status)).sort((x, y) => ORDER.indexOf(x.analysis.status) - ORDER.indexOf(y.analysis.status)),
    }))
    .filter((g) => g.items.length);

  return (
    <div className="stack-lg">
      <p className="note">
        <strong>Double progression</strong>
        Stay at a weight until every working set reaches the top of the rep range, then add the smallest step your equipment allows. Suggestions only change anything once you accept them.
      </p>
      <div className={styles.olCounts}>
        {ORDER.map((k) => (
          <span key={k} className={styles.olCount}>
            <b>{c[k] || 0}</b> {PROGRESSION_LABEL[k]}
          </span>
        ))}
      </div>
      <div className="row">
        <button type="button" className="chip" aria-pressed={filter === 'action'} onClick={() => setFilter('action')}>
          Needs attention
        </button>
        <button type="button" className="chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
          All exercises
        </button>
      </div>
      {!groups.length ? (
        <p className="small muted">
          {filter === 'action' ? 'Nothing needs a decision right now. Exercises appear here once you hit the top of a rep range or progress stalls.' : 'No programme exercises found.'}
        </p>
      ) : (
        groups.map((g) => (
          <Card key={g.templateId} title={g.name}>
            <ul className={styles.olList}>
              {g.items.map((it) => (
                <Item key={`${g.templateId}-${it.exercise._id}`} it={it} u={u} onDecide={decide} busy={busy} />
              ))}
            </ul>
          </Card>
        ))
      )}
    </div>
  );
}
