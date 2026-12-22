'use client';
import { useState } from 'react';
import Link from 'next/link';
import { GitCompareArrows, History, Trophy } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Form';
import { compareStats } from '@/lib/calc/compare';
import { PR_LABEL } from '@/lib/calc/prs';
import { fmtDate } from '@/lib/dates';
import { fmtNumber, kgToDisplay, round } from '@/lib/units';
import Delta from './Delta';
import styles from './compare.module.css';

const long = (k) => fmtDate(k, { day: 'numeric', month: 'short', year: 'numeric' });
const FEW = 6;

/** "40 kg × 10", "BW × 8" or "BW+5 kg × 6". */
export function setText(s, loadType, u) {
  if (!s) return '—';
  const w = round(kgToDisplay(s.weightKg, u), 1);
  if (loadType === 'bodyweight') return `${w ? `BW+${w} ${u}` : 'BW'} × ${s.reps}`;
  return `${w} ${u} × ${s.reps}`;
}

function strongest(list) {
  return list.reduce((a, b) => (b.topWeight > a.topWeight || (b.topWeight === a.topWeight && b.topReps > a.topReps) ? b : a));
}

/**
 * Previous against current performance, set by set, plus every logged session.
 * `series` is the exercise's full history, oldest first, in kg.
 */
export default function ExerciseCompare({ series, prs, loadType, units: u }) {
  const [pick, setPick] = useState({ before: null, now: null });
  const [all, setAll] = useState(false);
  if (!series.length) return null;

  const find = (id) => series.findIndex((s) => s.sessionId === id);
  const at = find(pick.now);
  const nowIndex = at >= 0 ? at : series.length - 1;
  const now = series[nowIndex];
  const earlier = series.slice(0, nowIndex);
  const before = earlier.find((s) => s.sessionId === pick.before) || earlier[earlier.length - 1] || null;
  const c = compareStats(before, now);
  const m = c.metrics;
  const prsOf = (id) => prs.filter((p) => String(p.sessionId) === id);
  const disp = (kg) => round(kgToDisplay(kg, u), 1);
  const quick = earlier.length > 1 ? [
    { label: 'Previous', s: earlier[earlier.length - 1] },
    { label: 'Best set', s: strongest(earlier) },
    { label: 'First', s: earlier[0] },
  ].filter((q, i, list) => list.findIndex((x) => x.s === q.s) === i) : [];
  const metrics = [
    { label: 'Top weight', m: m.topWeight, unit: u, weight: true, hide: !(m.topWeight?.now > 0 || m.topWeight?.before > 0) },
    { label: 'Total reps', m: m.reps },
    { label: 'Volume', m: m.volume, unit: u, weight: true, hide: !m.volume?.now },
    { label: 'Estimated 1RM', m: m.e1rm, unit: u, weight: true },
  ].filter((x) => x.m && !x.hide);
  const history = [...series].reverse();
  const shown = all ? history : history.slice(0, FEW);

  return (
    <>
      <Card title="Compare sessions" icon={GitCompareArrows} tight>
        {!before ? (
          <p className="small muted">
            One session logged so far, on {long(now.dateKey)}. The comparison appears after the next one.
          </p>
        ) : (
          <div className="stack">
            <div className={styles.pickers}>
              <Select label="Earlier session" value={before.sessionId} onChange={(e) => setPick({ now: now.sessionId, before: e.target.value })} options={[...earlier].reverse().map((s) => ({ value: s.sessionId, label: long(s.dateKey) }))} />
              <Select label="Later session" value={now.sessionId} onChange={(e) => setPick({ before: pick.before, now: e.target.value })} options={history.slice(0, -1).map((s) => ({ value: s.sessionId, label: long(s.dateKey) }))} />
            </div>
            {quick.length > 0 && (
              <div className="row-wrap">
                <span className="xs muted">Compare with</span>
                {quick.map((q) => (
                  <button key={q.label} type="button" className="chip chip-sm" aria-pressed={before.sessionId === q.s.sessionId} onClick={() => setPick({ now: now.sessionId, before: q.s.sessionId })}>
                    {q.label}
                  </button>
                ))}
              </div>
            )}

            <table className={styles.sets}>
              <thead>
                <tr>
                  <th scope="col">Set</th>
                  <th scope="col">{fmtDate(before.dateKey)}</th>
                  <th scope="col">{fmtDate(now.dateKey)}</th>
                  <th scope="col">Change</th>
                </tr>
              </thead>
              <tbody>
                {c.rows.map((r, i) => (
                  <tr key={i}>
                    <th scope="row">{i + 1}</th>
                    <td>{setText(r.before, loadType, u)}</td>
                    <td>
                      <b>{setText(r.now, loadType, u)}</b>
                    </td>
                    <td>
                      {r.weight == null ? (
                        <span className="xs muted">{r.now ? 'extra set' : 'not done'}</span>
                      ) : r.weight === 0 && r.reps === 0 ? (
                        <Delta value={0} />
                      ) : (
                        <span className={styles.deltas}>
                          {r.weight !== 0 && <Delta value={kgToDisplay(r.weight, u)} unit={u} />}
                          {r.reps !== 0 && <Delta value={r.reps} unit={Math.abs(r.reps) === 1 ? 'rep' : 'reps'} />}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <dl className={styles.metrics}>
              {metrics.map((x) => (
                <div key={x.label}>
                  <dt>{x.label}</dt>
                  <dd>
                    {fmtNumber(x.weight ? disp(x.m.now) : x.m.now, 1)}
                    {x.unit && <small> {x.unit}</small>}
                  </dd>
                  <Delta value={x.weight ? kgToDisplay(x.m.diff, u) : x.m.diff} unit={x.unit} pct={x.m.pct} />
                </div>
              ))}
            </dl>
            {!c.sameSets && <p className="xs muted">The two sessions have a different number of sets, so total reps and volume are not like for like.</p>}
            {prsOf(now.sessionId).length > 0 && (
              <p className="row-wrap small">
                <Trophy size={14} className="text-green" aria-hidden /> Records on {fmtDate(now.dateKey)}:
                {prsOf(now.sessionId).map((p) => (
                  <span key={p._id} className="badge badge-green">
                    {PR_LABEL[p.type]}
                  </span>
                ))}
              </p>
            )}
          </div>
        )}
      </Card>

      <Card title="Session history" icon={History} tight>
        <ol className={styles.history}>
          {shown.map((s) => (
            <li key={s.sessionId}>
              <Link href={`/workout/${s.sessionId}`}>
                <span className={styles.histDate}>{long(s.dateKey)}</span>
                <span className={styles.histSets}>
                  {s.topSets.map((x, i) => (
                    <span key={i}>{setText(x, loadType, u).replace(` ${u}`, '')}</span>
                  ))}
                </span>
                <span className={`xs muted ${styles.histTotal}`}>
                  {s.volume > 0 ? `${fmtNumber(kgToDisplay(s.volume, u))} ${u} volume` : `${s.reps} reps`}
                  {prsOf(s.sessionId).length > 0 && <Trophy size={12} className="text-green" aria-label="New record" />}
                </span>
              </Link>
            </li>
          ))}
        </ol>
        {history.length > FEW && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `Show all ${history.length} sessions`}
          </button>
        )}
      </Card>
    </>
  );
}
