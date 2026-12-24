'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Trophy, Dumbbell } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { CardsSkeleton, ErrorState, EmptyState } from '@/components/ui/Feedback';
import ShareButton from '@/components/app/ShareButton';
import { useApi } from '@/lib/client/useApi';
import { useUnits } from '@/components/app/ProfileContext';
import { PR_LABEL } from '@/lib/calc/prs';
import { recordsCard } from '@/lib/calc/shareCards';
import { kgToDisplay, round, fmtNumber } from '@/lib/units';
import { fmtDate, todayKey } from '@/lib/dates';
import styles from './progress.module.css';

const TYPES = ['weight', 'reps', 'e1rm', 'volume'];

export default function RecordsTab() {
  const u = useUnits();
  const { data, error, loading, reload } = useApi('/api/records');
  const [type, setType] = useState('');
  if (loading) return <CardsSkeleton count={2} h={260} />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  const w = (kg) => round(kgToDisplay(kg || 0, u), 1);
  const logged = data.lifts.filter((l) => l.bests.hasHistory);
  const notYet = data.lifts.filter((l) => !l.bests.hasHistory && l.isKey);
  const events = data.events.filter((e) => !type || e.type === type);
  const months = [];
  for (const e of events) {
    const m = e.dateKey.slice(0, 7);
    if (!months.length || months[months.length - 1].m !== m) months.push({ m, items: [] });
    months[months.length - 1].items.push(e);
  }
  const value = (e) => (e.type === 'reps' ? `${e.reps} reps at ${w(e.weightKg)} ${u}` : e.type === 'volume' ? `${fmtNumber(w(e.value))} ${u}` : `${w(e.value)} ${u}`);
  const prev = (e) => (e.previousValue ? (e.type === 'reps' ? `${e.previousValue} reps` : `${fmtNumber(w(e.previousValue), 1)} ${u}`) : null);

  return (
    <div className="stack-lg">
      <Card title="Best lifts" icon={Dumbbell} tight action={<ShareButton size="sm" card={recordsCard({ lifts: logged, today: todayKey(), units: u })} />}>
        {!logged.length ? (
          <p className="small muted">Your squat, bench, presses, RDL, pull-ups and rows show here once logged, with heaviest set and estimated 1RM.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Exercise</th>
                  <th style={{ textAlign: 'right' }}>Heaviest set</th>
                  <th style={{ textAlign: 'right' }}>Est. 1RM</th>
                  <th style={{ textAlign: 'right' }}>Best session volume</th>
                  <th style={{ textAlign: 'right' }}>Sessions</th>
                  <th style={{ textAlign: 'right' }}>Last</th>
                </tr>
              </thead>
              <tbody>
                {logged.map(({ exercise: ex, bests: b, isKey }) => (
                  <tr key={ex._id}>
                    <td>
                      <Link href={`/exercises/${ex._id}`}>{ex.name}</Link>
                      {isKey && <span className="xs faint"> · key lift</span>}
                    </td>
                    <td className="num">{b.maxWeight ? `${w(b.maxWeight)} ${u} × ${b.maxWeightReps}` : b.hasHistory && ex.loadType === 'bodyweight' ? 'Bodyweight' : '—'}</td>
                    <td className="num">{b.maxE1rm ? `${w(b.maxE1rm)} ${u}` : '—'}</td>
                    <td className="num">{b.maxVolume ? `${fmtNumber(w(b.maxVolume))} ${u}` : '—'}</td>
                    <td className="num">{b.sessions || 0}</td>
                    <td className="num">{b.lastDateKey ? fmtDate(b.lastDateKey) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {logged.length > 0 && notYet.length > 0 && (
          <p className="xs muted" style={{ marginTop: 10 }}>
            Key lifts not logged yet: {notYet.map((l) => l.exercise.name).join(', ')}.
          </p>
        )}
        <p className="xs muted" style={{ marginTop: 6 }}>
          Estimated 1RM uses the Epley formula on sets of 12 reps or fewer. It is an estimate, not a tested max.
        </p>
      </Card>

      <Card title="Record timeline" icon={Trophy}>
        <div className="row-wrap" style={{ marginBottom: 12 }}>
          <button type="button" className="chip chip-sm" aria-pressed={!type} onClick={() => setType('')}>
            All
          </button>
          {TYPES.map((t) => (
            <button key={t} type="button" className="chip chip-sm" aria-pressed={type === t} onClick={() => setType(type === t ? '' : t)}>
              {PR_LABEL[t]}
            </button>
          ))}
        </div>
        {!events.length ? (
          <EmptyState icon={Trophy} title="No records yet">
            The first time you log an exercise sets its baseline. Records count only against comparable sets: working sets, same exercise, and for rep records the same weight.
          </EmptyState>
        ) : (
          <div className="stack">
            {months.map(({ m, items }) => (
              <section key={m}>
                <span className="eyebrow">{fmtDate(`${m}-01`, { month: 'long', year: 'numeric' })}</span>
                <ol className={styles.timeline}>
                  {items.map((e) => (
                    <li key={e._id}>
                      <span className={styles.tlDot} aria-hidden />
                      <span className={styles.tlDate}>{fmtDate(e.dateKey)}</span>
                      <span className="small grow">
                        <b>{e.exerciseName}</b> · {PR_LABEL[e.type]} · {value(e)}
                        {prev(e) && <span className="muted"> (was {prev(e)})</span>}
                      </span>
                      <Link href={`/workout/${e.sessionId}`} className="xs muted">
                        Session
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
