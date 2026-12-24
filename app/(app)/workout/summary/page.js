'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { Trophy, CloudOff, Timer, Layers, Repeat, Weight, Dumbbell, ArrowUpRight, ArrowDownRight, Minus, Award } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/Feedback';
import ShareButton from '@/components/app/ShareButton';
import { CheckDraw, Odometer, staggerChild, staggerParent } from '@/components/ui/Motion';
import { loadSummary } from '@/lib/client/activeWorkout';
import { ACHIEVEMENT_BY_KEY } from '@/data/achievements';
import { PR_LABEL } from '@/lib/calc/prs';
import { workoutCard } from '@/lib/calc/shareCards';
import { fmtDuration, fmtDate } from '@/lib/dates';
import { kgToDisplay, round, fmtNumber } from '@/lib/units';
import styles from './summary.module.css';

function Delta({ now, before, unit = '', format = (v) => fmtNumber(v) }) {
  if (before == null || now == null) return null;
  const d = now - before;
  const Icon = d > 0 ? ArrowUpRight : d < 0 ? ArrowDownRight : Minus;
  return (
    <span className={`${styles.delta} ${d > 0 ? styles.up : d < 0 ? styles.down : ''}`}>
      <Icon size={12} aria-hidden />
      {d === 0 ? 'same as last time' : `${d > 0 ? '+' : '−'}${format(Math.abs(d))}${unit} vs last time`}
    </span>
  );
}

export default function Summary() {
  const [s, setS] = useState(undefined);
  useEffect(() => setS(loadSummary()), []);
  if (s === undefined) return null;
  if (!s)
    return (
      <div className="page">
        <EmptyState icon={Dumbbell} title="No recent workout" action={<Link href="/workout" className="btn btn-primary">Go to Workout</Link>}>
          Finish a workout to see its summary here.
        </EmptyState>
      </div>
    );

  const u = s.units || 'kg';
  const t = s.totals || {};
  const p = s.previous?.totals;
  const prs = s.prs || [];
  const name = s.payload?.templateName || 'Workout';
  const wv = (kg) => round(kgToDisplay(kg, u), 1);
  const prText = (pr) => {
    if (pr.type === 'reps') return `${pr.reps ?? pr.value} reps at ${wv(pr.weightKg)} ${u}`;
    if (pr.type === 'volume') return `${fmtNumber(wv(pr.value))} ${u} total`;
    if (pr.type === 'e1rm') return `${wv(pr.value)} ${u} estimated 1RM`;
    return `${wv(pr.value ?? pr.weightKg)} ${u}${pr.reps ? ` × ${pr.reps}` : ''}`;
  };

  return (
    <div className="page">
      <header className={styles.hero}>
        <motion.span className={styles.badge} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
          <CheckDraw size={34} strokeWidth={3} />
        </motion.span>
        <div>
          <span className="eyebrow">{fmtDate(s.payload?.dateKey, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <h1 className={styles.title}>{name} complete</h1>
          {s.queued && (
            <p className={styles.queued}>
              <CloudOff size={14} aria-hidden /> Saved on this device. It will upload automatically when you are back online; records are confirmed after it syncs.
            </p>
          )}
          {s.payload && (
            <div className={styles.share}>
              {/* Records found while offline are only confirmed after the sync, so they stay off the picture. */}
              <ShareButton card={workoutCard({ session: s.payload, totals: s.totals, prs: s.queued ? undefined : s.prs, units: u })} />
            </div>
          )}
        </div>
      </header>

      <motion.div className={styles.stats} variants={staggerParent} initial="hidden" animate="show">
        {[
          { icon: Timer, label: 'Duration', value: fmtDuration(s.payload?.durationSec), delta: <Delta now={s.payload?.durationSec} before={s.previous?.durationSec} format={(v) => fmtDuration(v)} /> },
          { icon: Dumbbell, label: 'Exercises', value: <Odometer value={t.exercises} />, delta: null },
          { icon: Layers, label: 'Working sets', value: <Odometer value={t.workingSets} />, delta: <Delta now={t.workingSets} before={p?.workingSets} /> },
          { icon: Repeat, label: 'Total reps', value: <Odometer value={t.reps} />, delta: <Delta now={t.reps} before={p?.reps} /> },
          {
            icon: Weight,
            label: 'Volume',
            value: (
              <>
                <Odometer value={Math.round(kgToDisplay(t.volumeKg || 0, u))} />
                <small>{u}</small>
              </>
            ),
            delta: <Delta now={Math.round(kgToDisplay(t.volumeKg || 0, u))} before={p ? Math.round(kgToDisplay(p.volumeKg || 0, u)) : null} unit={` ${u}`} />,
          },
          { icon: Trophy, label: 'Personal records', value: <Odometer value={prs.length} />, delta: null },
        ].map((it) => (
          <motion.div key={it.label} variants={staggerChild} className={styles.stat}>
            <it.icon size={16} aria-hidden className={styles.statIcon} />
            <span className="stat-label">{it.label}</span>
            <span className="stat-value">{it.value}</span>
            {it.delta}
          </motion.div>
        ))}
      </motion.div>
      {s.previous && <p className="xs muted" style={{ marginTop: 8 }}>Compared with your last {name} on {fmtDate(s.previous.dateKey)}.</p>}

      <div className="grid-2" style={{ marginTop: 20 }}>
        <Card title="Personal records" icon={Trophy}>
          {!prs.length ? (
            <p className="small muted">
              No new records this time. Records only count against comparable sets: same exercise, working sets, and for rep records the exact same weight.
            </p>
          ) : (
            <ul className={styles.prs}>
              {prs.map((pr, i) => (
                <motion.li key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.08 }}>
                  <span className={styles.prIcon}>
                    <Trophy size={16} />
                  </span>
                  <div className="grow">
                    <strong className="small">{pr.exerciseName || pr.name}</strong>
                    <span className="xs muted"> · {PR_LABEL[pr.type]}</span>
                    <p className="small">{prText(pr)}</p>
                  </div>
                </motion.li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Exercises" icon={Dumbbell}>
          <ul className={styles.exList}>
            {(s.payload?.entries || [])
              .filter((e) => !e.skipped)
              .map((e, i) => {
                const working = e.sets.filter((x) => !x.isWarmup);
                return (
                  <li key={i}>
                    <span className="small">{e.exercises.map((x) => x.name).join(' + ')}</span>
                    <span className="xs muted mono">
                      {working
                        .map((x) => x.parts.map((pt) => (pt.stages[0] ? `${wv(pt.stages[0].weightKg)}×${pt.stages[0].reps}` : '')).join('/'))
                        .join('  ')}
                    </span>
                  </li>
                );
              })}
          </ul>
          {s.payload?.cardio && (
            <p className="xs muted" style={{ marginTop: 10 }}>
              Cardio: {s.payload.cardio.minutes} min
            </p>
          )}
        </Card>
      </div>

      {s.newAchievements?.length > 0 && (
        <Card title="Achievements unlocked" icon={Award} className={styles.ach}>
          <div className="row-wrap">
            {s.newAchievements.map((a) => (
              <span key={a.key || a} className="badge badge-orange">
                {ACHIEVEMENT_BY_KEY[a.key || a]?.title || a.title || a.key}
              </span>
            ))}
          </div>
        </Card>
      )}

      <div className="row-wrap" style={{ marginTop: 24 }}>
        {s.sessionId && (
          <Link href={`/workout/${s.sessionId}`} className="btn btn-glass">
            View or edit session
          </Link>
        )}
        <Link href="/recovery" className="btn btn-ghost">
          Log recovery
        </Link>
        <Link href="/dashboard" className="btn btn-primary">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
