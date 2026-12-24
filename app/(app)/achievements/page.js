'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { Trophy, Flame, Medal, Lock, Target, ArrowRight } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { PageHeader, CardsSkeleton, ErrorState } from '@/components/ui/Feedback';
import { useApi, invalidate } from '@/lib/client/useApi';
import { post } from '@/lib/client/api';
import ShareButton from '@/components/app/ShareButton';
import { useUnits } from '@/components/app/ProfileContext';
import { PR_LABEL } from '@/lib/calc/prs';
import { achievementsCard, badgeCard } from '@/lib/calc/shareCards';
import { kgToDisplay, round, fmtNumber } from '@/lib/units';
import { fmtDate, todayKey } from '@/lib/dates';
import styles from './achievements.module.css';

const TIER = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };

function Badge({ a, fresh, i }) {
  const unlocked = !!a.unlockedAt;
  const pct = a.target ? Math.round((a.progress / a.target) * 100) : 0;
  return (
    <motion.li
      className={`${styles.badge} ${styles[a.tier]} ${unlocked ? styles.unlocked : ''} ${fresh ? styles.fresh : ''}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(i * 0.025, 0.4), duration: 0.3 }}
    >
      <span className={styles.medal} aria-hidden>
        {unlocked ? <Medal size={22} /> : <Lock size={18} />}
      </span>
      <div className={styles.badgeText}>
        <strong className="small">{a.title}</strong>
        <span className="xs muted">{a.detail}</span>
        {unlocked ? (
          <span className="xs">
            {TIER[a.tier]} · {new Date(a.unlockedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
            {fresh && <span className="badge badge-orange" style={{ marginLeft: 6 }}>New</span>}
          </span>
        ) : (
          <span className={styles.progress} aria-label={`${a.progress} of ${a.target}`}>
            <span className={styles.track}>
              <span style={{ width: `${pct}%` }} />
            </span>
            <span className="xs muted num">
              {fmtNumber(a.progress)}/{fmtNumber(a.target)}
            </span>
          </span>
        )}
      </div>
      {unlocked && <ShareButton small what={`${a.title} badge`} card={badgeCard(a)} />}
    </motion.li>
  );
}

export default function AchievementsPage() {
  const u = useUnits();
  const { data, error, loading, reload } = useApi('/api/achievements');
  // Remember which badges were new on first load, then mark them seen on the server.
  const [fresh, setFresh] = useState(null);
  const marked = useRef(false);
  if (data && fresh === null) setFresh(new Set(data.unseen));
  useEffect(() => {
    if (!data?.unseen?.length || marked.current) return;
    marked.current = true;
    post('/api/achievements/seen').then(() => invalidate('/api/notifications')).catch(() => {});
  }, [data]);

  const card = data && achievementsCard({ ...data, units: u, today: todayKey() });
  const header = (
    <PageHeader
      eyebrow="Milestones"
      title="Achievements"
      subtitle="Every badge here is earned from your logged data. Nothing is awarded for opening the app."
      actions={card && <ShareButton card={card} />}
    />
  );
  if (loading)
    return (
      <div className="page">
        {header}
        <CardsSkeleton count={4} />
      </div>
    );
  if (error && !data)
    return (
      <div className="page">
        {header}
        <ErrorState error={error} onRetry={reload} />
      </div>
    );

  const list = [...data.achievements].sort((a, b) => (b.unlockedAt ? 1 : 0) - (a.unlockedAt ? 1 : 0) || b.progress / b.target - a.progress / a.target);
  const unlocked = list.filter((a) => a.unlockedAt).length;
  const w = (kg) => round(kgToDisplay(kg || 0, u), 1);

  return (
    <div className="page">
      {header}
      <div className={styles.top}>
        <div className={styles.streak}>
          <Flame size={26} aria-hidden />
          <div>
            <span className="stat-label">Weekly streak</span>
            <span className="stat-value">
              {data.streaks.current}
              <small> week{data.streaks.current === 1 ? '' : 's'}</small>
            </span>
            <span className="xs muted">Weeks in a row with 3+ workouts. Best: {data.streaks.best}. A missed day never resets it; only a week under 3 does.</span>
          </div>
        </div>
        <div className={styles.totals}>
          <div className="stat">
            <span className="stat-label">Badges</span>
            <span className="stat-value">
              {unlocked}
              <small>/{list.length}</small>
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">Workouts</span>
            <span className="stat-value">{fmtNumber(data.totals.workouts)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Records</span>
            <span className="stat-value">{fmtNumber(data.totals.prs)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Volume lifted</span>
            <span className="stat-value">
              {fmtNumber(kgToDisplay(data.totals.volume, u))}
              <small>{u}</small>
            </span>
          </div>
        </div>
      </div>

      <Card title="This month" icon={Target} tight>
        <ul className={styles.challenges}>
          {data.challenges.map((c) => (
            <li key={c.key} className={c.done ? styles.done : ''}>
              <div className="between">
                <span className="small">{c.title}</span>
                <span className="xs muted num">
                  {c.progress}/{c.target}
                </span>
              </div>
              <span className={styles.track}>
                <span style={{ width: `${Math.min(100, (c.progress / c.target) * 100)}%` }} />
              </span>
            </li>
          ))}
        </ul>
        <p className="xs faint" style={{ marginTop: 10 }}>
          Challenges reset on the 1st. They are there for motivation; a month that falls short still counts every session you did.
        </p>
      </Card>

      <section style={{ marginTop: 24 }}>
        <h2 className="section-title">Badges</h2>
        <ul className={styles.grid}>
          {list.map((a, i) => (
            <Badge key={a.key} a={a} i={i} fresh={fresh?.has(a.key)} />
          ))}
        </ul>
      </section>

      <Card title="Record timeline" icon={Trophy} tight action={<Link href="/progress?tab=records" className="xs muted">All records <ArrowRight size={12} /></Link>} className={styles.timelineCard}>
        {!data.prs.length ? (
          <p className="small muted">Records appear once you beat a previous best. The first time you log an exercise sets its baseline.</p>
        ) : (
          <ol className={styles.timeline}>
            {data.prs.slice(0, 12).map((e) => (
              <li key={e._id}>
                <span className={styles.tlDate}>{fmtDate(e.dateKey)}</span>
                <span className="small">
                  <b>{e.exerciseName}</b> · {PR_LABEL[e.type]} · {e.type === 'reps' ? `${e.reps} reps at ${w(e.weightKg)} ${u}` : `${fmtNumber(w(e.value), 1)} ${u}`}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
