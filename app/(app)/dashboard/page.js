'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  Play,
  Dumbbell,
  Timer,
  Layers,
  HeartPulse,
  CheckCircle2,
  Scale,
  Trophy,
  Ruler,
  BedDouble,
  Lightbulb,
  UtensilsCrossed,
  Camera,
  CalendarDays,
  ArrowUpRight,
  Moon,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { CardsSkeleton, ErrorState, EmptyState } from '@/components/ui/Feedback';
import { Odometer, ProgressRing, ScrambleText, CheckDraw, staggerParent, staggerChild } from '@/components/ui/Motion';
import { Sparkline } from '@/components/charts/Charts';
import Avatar from '@/components/app/Avatar';
import LogWeightModal from '@/components/app/LogWeightModal';
import ShareButton from '@/components/app/ShareButton';
import { useApi } from '@/lib/client/useApi';
import { get } from '@/lib/client/api';
import { measurementsCard, periodCard, recordsCard, recoveryCard, weightCard, workoutCard } from '@/lib/calc/shareCards';
import { useModeName } from '@/components/app/ProfileContext';
import { GOAL_LABEL, MEASUREMENT_FIELDS, MUSCLE_LABEL } from '@/lib/constants';
import { fmtDate, fmtDuration, parseKey } from '@/lib/dates';
import { fmtWeight, fmtNumber, kgToDisplay, round } from '@/lib/units';
import styles from './dashboard.module.css';

const MEASURE_LABEL = {
  chest: 'Chest',
  shoulders: 'Shoulders',
  waist: 'Waist',
  bicepL: 'Bicep L',
  bicepR: 'Bicep R',
  thighL: 'Thigh L',
  thighR: 'Thigh R',
  calfL: 'Calf L',
  calfR: 'Calf R',
};

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Late night';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function Header({ d }) {
  const modeName = useModeName();
  const [greet, setGreet] = useState('');
  useEffect(() => setGreet(greeting()), []);
  const first = (d.profile.name || '').split(' ')[0];
  const dateLong = parseKey(d.today).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  return (
    <header className={styles.header}>
      <div className={styles.headText}>
        <span className="eyebrow">{dateLong}</span>
        <h1 className={styles.hello}>
          {greet ? <ScrambleText text={`${greet}, ${first}`} /> : <span>&nbsp;</span>}
        </h1>
        <p className={styles.brandLine}>
          <span className={styles.brand}>{d.profile.brand}</span>
          <span className="faint">Bodybuilding performance system</span>
        </p>
        <div className="row-wrap" style={{ marginTop: 12 }}>
          <span className="badge badge-orange">{GOAL_LABEL[d.profile.goal] || d.profile.goal}</span>
          <span className="badge">{d.profile.programName}</span>
          <Link href="/program" className="badge badge-blue">
            {modeName(d.profile.scheduleMode)}
          </Link>
        </div>
      </div>
      <Link href="/settings" className={styles.headAvatar} aria-label="Profile settings">
        <Avatar fileId={d.profile.avatarFileId} name={d.profile.name} size={64} ring />
      </Link>
    </header>
  );
}

function WeekStrip({ week, today }) {
  return (
    <ol className={styles.week} aria-label="This week">
      {week.map((day) => {
        const state = day.pr ? 'pr' : day.done ? 'done' : !day.planned ? 'rest' : day.dateKey < today ? 'missed' : 'planned';
        const restName = day.closed ? `Gym closed, ${day.closed}` : 'Rest';
        const label = { pr: 'Completed with a PR', done: 'Completed', rest: 'Rest day', missed: 'Not logged', planned: 'Planned' }[state];
        return (
          <li key={day.dateKey} className={`${styles.day} ${styles[state]} ${day.dateKey === today ? styles.isToday : ''}`} title={`${fmtDate(day.dateKey, { weekday: 'long', day: 'numeric', month: 'short' })}: ${day.planned || restName} · ${label}`}>
            <span className={styles.dayName}>{fmtDate(day.dateKey, { weekday: 'narrow' })}</span>
            <span className={styles.dayDot}>{day.done ? <CheckDraw size={12} strokeWidth={3.5} /> : null}</span>
            <span className="sr-only">
              {day.planned || restName}, {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function TodayCard({ d }) {
  const modeName = useModeName();
  const t = d.todayPlan;
  const done = d.doneToday;
  if (done.length) {
    const s = done[0];
    return (
      <Card hero className={`${styles.today} sheen`}>
        <span className="eyebrow">Today</span>
        <div className={styles.todayDone}>
          <span className={styles.doneIcon}>
            <CheckDraw size={28} />
          </span>
          <div>
            <h2 className={styles.todayTitle}>{s.templateName || 'Workout'} done</h2>
            <p className="muted small">
              {fmtDuration(s.durationSec)} · {s.totals?.workingSets || 0} working sets · {fmtNumber(kgToDisplay(s.totals?.volumeKg || 0, d.profile.units), 0)} {d.profile.units} volume
            </p>
          </div>
        </div>
        <div className="row-wrap">
          <Link href={`/workout/${s._id}`} className="btn btn-glass">
            View session
          </Link>
          <ShareButton what="workout" card={() => get(`/api/workouts/${s._id}`).then((r) => workoutCard({ session: r.session, prs: r.prs, units: d.profile.units }))} />
          <Link href="/recovery" className="btn btn-ghost">
            Log recovery
          </Link>
        </div>
        <WeekStrip week={d.week} today={d.today} />
      </Card>
    );
  }
  if (!t) {
    return (
      <Card hero className={styles.today}>
        <span className="eyebrow">Today · {d.todayClosed ? 'gym closed' : 'rest day'}</span>
        <h2 className={styles.todayTitle}>{d.todayClosed ? `${d.todayClosed}, a rest day` : modeName(d.profile.scheduleMode) === 'University schedule' ? 'University day, no training planned' : 'Complete rest'}</h2>
        <p className="muted small" style={{ maxWidth: 520 }}>
          Muscle is built between sessions. Eat to your targets, get your sleep in, and keep moving lightly if you feel like it.
        </p>
        <div className={styles.restGrid}>
          <Link href="/recovery" className={styles.restItem}>
            <Moon size={18} aria-hidden />
            <span>Recovery check-in</span>
          </Link>
          <Link href="/nutrition" className={styles.restItem}>
            <UtensilsCrossed size={18} aria-hidden />
            <span>Hit protein</span>
          </Link>
          <Link href="/cardio" className={styles.restItem}>
            <HeartPulse size={18} aria-hidden />
            <span>Easy walk</span>
          </Link>
        </div>
        <div className="row-wrap">
          <Link href="/workout" className="btn btn-ghost btn-sm">
            Train anyway
          </Link>
        </div>
        <WeekStrip week={d.week} today={d.today} />
      </Card>
    );
  }
  return (
    <Card hero className={`${styles.today} sheen`}>
      <span className="eyebrow">Today&apos;s workout</span>
      <h2 className={styles.todayTitle}>{t.name}</h2>
      {t.sections?.length > 0 && <p className="muted small">{t.sections.join(' · ')}</p>}
      <div className={styles.todayStats}>
        <span>
          <Dumbbell size={16} aria-hidden /> <b>{t.exercises}</b> exercises
        </span>
        <span>
          <Layers size={16} aria-hidden /> <b>{t.sets}</b> working sets
        </span>
        <span>
          <Timer size={16} aria-hidden /> about <b>{t.minutes}</b> min
        </span>
        {t.cardio?.required && (
          <span>
            <HeartPulse size={16} aria-hidden /> cardio {t.cardio.minMinutes}–{t.cardio.maxMinutes} min
          </span>
        )}
      </div>
      <div className="row-wrap">
        <Link href={`/workout/live?templateId=${t.templateId}`} className="btn btn-primary btn-lg">
          <Play size={18} aria-hidden /> Start workout
        </Link>
        <Link href={`/program/${t.templateId}`} className="btn btn-ghost">
          See exercises
        </Link>
      </div>
      <WeekStrip week={d.week} today={d.today} />
    </Card>
  );
}

function WeeklyCard({ d }) {
  const w = d.weekly;
  const u = d.profile.units;
  // A copy stored before days carried their sessions has nothing to share yet.
  const card = d.week.every((x) => x.sessions) ? periodCard({ days: d.week, cardioMinutes: w.cardioMinutes, units: u }) : null;
  return (
    <Card
      title="This week"
      icon={CalendarDays}
      action={
        <div className="row">
          <Link href="/history" className="xs muted">Calendar</Link>
          <ShareButton small card={card} />
        </div>
      }
    >
      <div className={styles.weekly}>
        <ProgressRing value={w.sessions} max={Math.max(w.planned, 1)} size={124} stroke={11}>
          <span className={styles.ringValue}>
            {w.sessions}
            <small>/{w.planned}</small>
          </span>
          <span className="xs muted">workouts</span>
        </ProgressRing>
        <div className={styles.weeklyStats}>
          <div className="stat">
            <span className="stat-label">Working sets</span>
            <span className="stat-value sm">
              <Odometer value={w.workingSets} />
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">Volume</span>
            <span className="stat-value sm">
              <Odometer value={Math.round(kgToDisplay(w.volumeKg, u))} />
              <small>{u}</small>
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">Time trained</span>
            <span className="stat-value sm">{fmtDuration(w.durationSec)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">New PRs</span>
            <span className="stat-value sm">
              <Odometer value={w.prs} />
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">Cardio</span>
            <span className="stat-value sm">
              <Odometer value={w.cardioMinutes} />
              <small>min</small>
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">Completion</span>
            <span className="stat-value sm">{w.consistency == null ? '—' : `${w.consistency}%`}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}

function BodyCard({ d, onLog }) {
  const b = d.body;
  const u = d.profile.units;
  const change = b.weightKg != null && b.startWeightKg != null ? b.weightKg - b.startWeightKg : null;
  const toGo = b.weightKg != null && b.targetWeightKg != null ? b.targetWeightKg - b.weightKg : null;
  const pct =
    b.weightKg != null && b.targetWeightKg != null && b.startWeightKg != null && b.targetWeightKg !== b.startWeightKg
      ? Math.max(0, Math.min(100, ((b.weightKg - b.startWeightKg) / (b.targetWeightKg - b.startWeightKg)) * 100))
      : null;
  return (
    <Card
      title="Body"
      icon={Scale}
      action={
        <div className="row">
          <Button size="sm" variant="glass" onClick={onLog}>Log weight</Button>
          <ShareButton small card={weightCard({ points: b.weights, targetKg: b.targetWeightKg, units: u })} />
        </div>
      }
    >
      {b.weightKg == null ? (
        <EmptyState icon={Scale} title="No weigh-ins yet">
          Log your bodyweight to track your lean bulk.
        </EmptyState>
      ) : (
        <div className="stack-sm">
          <div className="between">
            <div className="stat">
              <span className="stat-label">Bodyweight · {fmtDate(b.weightDate)}</span>
              <span className="stat-value lg">
                <Odometer value={round(kgToDisplay(b.weightKg, u), 1)} decimals={1} />
                <small>{u}</small>
              </span>
            </div>
            {change != null && (
              <span className={`badge ${change >= 0 ? 'badge-green' : 'badge-amber'}`}>
                {change >= 0 ? '+' : ''}
                {fmtWeight(change, u)} {u} since start
              </span>
            )}
          </div>
          <Sparkline data={b.weights} />
          {pct != null && (
            <div className="stack-sm">
              <div className="between xs muted">
                <span>
                  Start {fmtWeight(b.startWeightKg, u)} {u}
                </span>
                <span>
                  Target {fmtWeight(b.targetWeightKg, u)} {u}
                </span>
              </div>
              <div className="bar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to target weight">
                <span style={{ width: `${pct}%` }} />
              </div>
              <span className="xs muted">
                {Math.abs(toGo) < 0.05 ? 'Target reached' : `${fmtWeight(Math.abs(toGo), u)} ${u} ${toGo > 0 ? 'to gain' : 'to lose'}`}
              </span>
            </div>
          )}
          <div className={styles.bodyMini}>
            <div className="stat">
              <span className="stat-label">Height</span>
              <span className="stat-value sm">
                {b.heightCm ?? '—'}
                {b.heightCm ? <small>cm</small> : null}
              </span>
            </div>
            <div className="stat">
              <span className="stat-label">BMI</span>
              <span className="stat-value sm">{b.bmi ?? '—'}</span>
            </div>
            <div className="stat">
              <span className="stat-label">Body fat</span>
              <span className="stat-value sm">{b.bodyFatPct != null ? `${b.bodyFatPct}%` : '—'}</span>
            </div>
            <div className="stat">
              <span className="stat-label">Muscle mass</span>
              <span className="stat-value sm">{b.skeletalMuscleKg != null ? `${fmtWeight(b.skeletalMuscleKg, u)}` : '—'}</span>
            </div>
          </div>
          {b.bmi != null && <p className="xs faint">BMI does not separate muscle from fat, so it reads high for muscular people. Shown for reference only.</p>}
        </div>
      )}
    </Card>
  );
}

function LiftsCard({ d }) {
  const u = d.profile.units;
  const lifts = d.lifts.filter((l) => l.bests.hasHistory);
  return (
    <Card
      title="Strength records"
      icon={Trophy}
      action={
        <div className="row">
          <Link href="/progress" className="xs muted">All records</Link>
          <ShareButton small card={recordsCard({ lifts, today: d.today, units: u })} />
        </div>
      }
    >
      {!lifts.length ? (
        <EmptyState icon={Trophy} title="No lifts logged yet">
          Your best squat, bench, press, RDL, pull-up and row numbers appear here after your first sessions.
        </EmptyState>
      ) : (
        <motion.ul className={styles.lifts} variants={staggerParent} initial="hidden" animate="show">
          {d.lifts.map(({ exercise, bests }) => (
            <motion.li key={exercise._id} variants={staggerChild}>
              <Link href={`/exercises/${exercise._id}`} className={styles.lift}>
                <span className={styles.liftName}>{exercise.name}</span>
                {bests.hasHistory ? (
                  exercise.loadType === 'bodyweight' && !bests.maxWeight ? (
                    <span className={styles.liftBest}>
                      <b>{bests.maxWeightReps}</b> reps
                    </span>
                  ) : (
                    <span className={styles.liftBest}>
                      <b>{fmtWeight(bests.maxWeight, u)}</b> {u} × {bests.maxWeightReps}
                      {bests.maxE1rm > 0 && <span className="xs muted"> · e1RM {fmtWeight(bests.maxE1rm, u)}</span>}
                    </span>
                  )
                ) : (
                  <span className="xs faint">Not logged yet</span>
                )}
              </Link>
            </motion.li>
          ))}
        </motion.ul>
      )}
    </Card>
  );
}

function MeasuresCard({ d }) {
  const m = d.body.measures;
  const rows = Object.entries(m).filter(([, v]) => v);
  const shared = rows.map(([k, v]) => ({ label: MEASUREMENT_FIELDS.find((f) => f.key === k).label, value: v.value, unit: 'cm', change: v.dateKey === v.firstDate ? null : round(v.value - v.first, 1), dateKey: v.dateKey }));
  return (
    <Card
      title="Measurements"
      icon={Ruler}
      action={
        <div className="row">
          <Link href="/body" className="xs muted">Body analytics</Link>
          <ShareButton small card={measurementsCard({ rows: shared })} />
        </div>
      }
    >
      {!rows.length ? (
        <EmptyState icon={Ruler} title="No measurements yet" action={<Link href="/body?tab=measurements" className="btn btn-glass btn-sm">Add measurements</Link>}>
          Chest, arms, waist, thighs and calves tell you where the weight is going.
        </EmptyState>
      ) : (
        <ul className={styles.measures}>
          {rows.map(([k, v]) => {
            const diff = v.value - v.first;
            return (
              <li key={k}>
                <span className="small muted">{MEASURE_LABEL[k]}</span>
                <span className="num">
                  <b>{v.value}</b> <small className="muted">cm</small>
                </span>
                <span className={`xs ${diff > 0 ? 'text-green' : diff < 0 ? 'text-amber' : 'faint'}`}>
                  {v.dateKey === v.firstDate ? 'first entry' : `${diff > 0 ? '+' : ''}${round(diff, 1)} cm`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function RecoveryCard({ d }) {
  const r = d.recovery;
  const trained = r.muscles.filter((m) => m.daysAgo != null).sort((a, b) => a.daysAgo - b.daysAgo);
  return (
    <Card
      title="Recovery"
      icon={BedDouble}
      action={
        <div className="row">
          <Link href="/recovery" className="xs muted">Check in</Link>
          <ShareButton small card={recoveryCard({ readiness: r.readiness, dateKey: r.latest?.dateKey, lastSleep: r.lastSleep, daysOff: r.restDaysThisWeek })} />
        </div>
      }
    >
      <div className={styles.recovery}>
        {r.readiness ? (
          <ProgressRing value={r.readiness.score} max={100} size={96} stroke={9}>
            <span className={styles.ringValueSm}>{r.readiness.score}</span>
          </ProgressRing>
        ) : (
          <div className={styles.ringEmpty}>
            <span className="xs muted">No check-in</span>
          </div>
        )}
        <div className="stack-sm grow">
          <strong className="small">{r.readiness ? r.readiness.label : 'How are you feeling?'}</strong>
          <span className="xs muted">
            {r.readiness ? `From your check-in on ${fmtDate(r.latest.dateKey)}. Self-reported, not a medical measure.` : 'A 20-second check-in gives a readiness score from sleep, soreness, fatigue, energy and stress.'}
          </span>
          <div className="row-wrap xs">
            <span className="badge">Sleep {r.lastSleep != null ? `${r.lastSleep} h` : '—'}</span>
            <span className="badge">Rest days this week {r.restDaysThisWeek}</span>
          </div>
        </div>
      </div>
      {trained.length > 0 && (
        <>
          <div className="divider" />
          <span className="xs muted">Days since each muscle was last trained directly</span>
          <div className={styles.muscles}>
            {trained.map((m) => (
              <span key={m.muscle} className={`${styles.muscle} ${m.daysAgo <= 1 ? styles.fresh : m.daysAgo <= 3 ? styles.mid : ''}`}>
                {MUSCLE_LABEL[m.muscle]} <b>{m.daysAgo === 0 ? 'today' : `${m.daysAgo}d`}</b>
              </span>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

const KIND = { measured: ['Measured', 'badge-blue'], estimate: ['Estimate', 'badge-amber'], recommendation: ['Suggestion', 'badge-orange'] };

function InsightsCard({ d }) {
  if (!d.insights?.length) return null;
  return (
    <Card title="Insights" icon={Lightbulb} action={<Link href="/progress?tab=insights" className="xs muted">Smart insights</Link>}>
      <ul className={styles.insights}>
        {d.insights.map((it, i) => (
          <li key={i}>
            <span className={`badge ${KIND[it.kind]?.[1] || ''}`}>{KIND[it.kind]?.[0] || it.kind}</span>
            <div>
              <strong className="small">{it.title}</strong>
              <p className="xs muted">{it.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function QuickActions({ d, onLogWeight }) {
  const start = d.todayPlan && !d.doneToday.length ? `/workout/live?templateId=${d.todayPlan.templateId}` : '/workout';
  const items = [
    { href: start, icon: Play, label: 'Start workout', primary: true },
    { onClick: onLogWeight, icon: Scale, label: 'Log weight' },
    { href: '/nutrition', icon: UtensilsCrossed, label: 'Log a meal' },
    { href: '/cardio?new=1', icon: HeartPulse, label: 'Log cardio' },
    { href: '/recovery', icon: BedDouble, label: 'Recovery check-in' },
    { href: '/body?tab=photos', icon: Camera, label: 'Progress photo' },
  ];
  return (
    <div className={styles.quick}>
      {items.map((it) => {
        const inner = (
          <>
            <it.icon size={19} aria-hidden />
            <span>{it.label}</span>
            <ArrowUpRight size={14} className={styles.quickArrow} aria-hidden />
          </>
        );
        return it.href ? (
          <Link key={it.label} href={it.href} className={`${styles.quickItem} ${it.primary ? styles.quickPrimary : ''}`}>
            {inner}
          </Link>
        ) : (
          <button key={it.label} type="button" onClick={it.onClick} className={styles.quickItem}>
            {inner}
          </button>
        );
      })}
    </div>
  );
}

export default function Dashboard() {
  const { data: d, error, loading, reload } = useApi('/api/dashboard');
  const [logWeight, setLogWeight] = useState(false);

  if (loading)
    return (
      <div className="page">
        <div className="skeleton" style={{ height: 120, borderRadius: 22, marginBottom: 24 }} />
        <CardsSkeleton count={6} h={220} />
      </div>
    );
  if (error && !d)
    return (
      <div className="page">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  if (!d) return null;

  return (
    <div className="page">
      <Header d={d} />
      <QuickActions d={d} onLogWeight={() => setLogWeight(true)} />
      <div className={styles.grid}>
        <div className={styles.span7}>
          <TodayCard d={d} />
        </div>
        <div className={styles.span5}>
          <WeeklyCard d={d} />
        </div>
        <div className={styles.span5}>
          <BodyCard d={d} onLog={() => setLogWeight(true)} />
        </div>
        <div className={styles.span7}>
          <LiftsCard d={d} />
        </div>
        <div className={styles.span6}>
          <RecoveryCard d={d} />
        </div>
        <div className={styles.span6}>
          <MeasuresCard d={d} />
        </div>
        {d.insights?.length > 0 && (
          <div className={styles.span12}>
            <InsightsCard d={d} />
          </div>
        )}
      </div>
      <LogWeightModal open={logWeight} onClose={() => setLogWeight(false)} units={d.profile.units} />
    </div>
  );
}
