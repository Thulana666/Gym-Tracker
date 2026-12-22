'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Play, Dumbbell, Repeat, Timer, Layers, Plus, History, CalendarDays, Trophy, ChevronRight, HeartPulse } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { PageHeader, CardsSkeleton, EmptyState, ErrorState } from '@/components/ui/Feedback';
import { useApi, setCache } from '@/lib/client/useApi';
import { useModeName } from '@/components/app/ProfileContext';
import { get } from '@/lib/client/api';
import { loadActive, subscribeActive } from '@/lib/client/activeWorkout';
import { elapsedSec } from '@/lib/client/workoutState';
import { estimateMinutes, plannedSets, exerciseCount } from '@/lib/schedule';
import { fmtDate, fmtDuration, fmtClock, todayKey } from '@/lib/dates';
import { kgToDisplay, fmtNumber } from '@/lib/units';
import { WEEKDAYS, WEEKDAY_LABEL } from '@/lib/constants';
import styles from './workout.module.css';

const WARM_KEY = 't666:prefill-warmed';

/** Saves every template's start data on the device once a day so workouts can start offline. */
function useWarmOffline(templates) {
  useEffect(() => {
    if (!templates?.length || !navigator.onLine) return;
    const stamp = `${todayKey()}:${templates.map((t) => t._id).join(',')}`;
    if (localStorage.getItem(WARM_KEY) === stamp) return;
    Promise.all(
      templates.map((t) => {
        const url = `/api/workouts/prefill?templateId=${t._id}`;
        return get(url).then((res) => setCache(url, res));
      })
    )
      .then(() => localStorage.setItem(WARM_KEY, stamp))
      .catch(() => {});
  }, [templates]);
}

function ActiveCard() {
  const [a, setA] = useState(null);
  const [, tick] = useState(0);
  useEffect(() => {
    setA(loadActive());
    return subscribeActive(setA);
  }, []);
  useEffect(() => {
    if (!a || a.pausedAt) return;
    const id = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [a]);
  if (!a) return null;
  const sets = a.entries.reduce((n, e) => n + e.sets.filter((s) => s.completed && !s.isWarmup).length, 0);
  return (
    <Card hero className={styles.active}>
      <span className="eyebrow">In progress{a.pausedAt ? ' · paused' : ''}</span>
      <div className="between" style={{ alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h2 className={styles.bigTitle}>{a.templateName}</h2>
          <p className="small muted">
            <span className="mono">{fmtClock(elapsedSec(a))}</span> · {sets} working sets logged
          </p>
        </div>
        <Link href="/workout/live" className="btn btn-primary btn-lg">
          <Play size={18} /> Resume
        </Link>
      </div>
    </Card>
  );
}

export default function WorkoutHub() {
  const modeName = useModeName();
  const dash = useApi('/api/dashboard');
  const prog = useApi('/api/program');
  const recent = useApi('/api/workouts?limit=6');
  const [hasActive, setHasActive] = useState(false);
  useEffect(() => setHasActive(!!loadActive()), []);
  useWarmOffline(prog.data?.program?.templates);

  if (dash.loading || prog.loading)
    return (
      <div className="page">
        <PageHeader eyebrow="Train" title="Workout" />
        <CardsSkeleton count={4} h={150} />
      </div>
    );
  if ((dash.error && !dash.data) || (prog.error && !prog.data))
    return (
      <div className="page">
        <PageHeader eyebrow="Train" title="Workout" />
        <ErrorState error={dash.error || prog.error} onRetry={() => (dash.reload(), prog.reload())} />
      </div>
    );

  const d = dash.data;
  const program = prog.data.program;
  const u = d?.profile?.units || 'kg';
  const t = d?.todayPlan;
  const done = d?.doneToday || [];
  const mode = program && d?.profile?.scheduleMode;
  const daysFor = (tid) => WEEKDAYS.filter((day) => String(program.schedules?.[mode]?.[day] || '') === String(tid)).map((day) => WEEKDAY_LABEL[day].slice(0, 3));

  return (
    <div className="page">
      <PageHeader
        eyebrow="Train"
        title="Workout"
        subtitle={mode ? modeName(mode) : undefined}
        actions={
          <Link href="/history" className="btn btn-glass">
            <CalendarDays size={16} /> Calendar
          </Link>
        }
      />
      <div className="stack-lg">
        <ActiveCard />

        {!hasActive && (
          <Card hero className={styles.today}>
            <span className="eyebrow">Today · {fmtDate(d.today, { weekday: 'long', day: 'numeric', month: 'short' })}</span>
            {done.length > 0 ? (
              <>
                <h2 className={styles.bigTitle}>{done[0].templateName} logged</h2>
                <p className="small muted">
                  {fmtDuration(done[0].durationSec)} · {done[0].totals?.workingSets} working sets · {fmtNumber(kgToDisplay(done[0].totals?.volumeKg || 0, u), 0)} {u}
                </p>
                <div className="row-wrap">
                  <Link href={`/workout/${done[0]._id}`} className="btn btn-glass">
                    View session
                  </Link>
                </div>
              </>
            ) : t ? (
              <>
                <h2 className={styles.bigTitle}>{t.name}</h2>
                <div className={styles.meta}>
                  <span>
                    <Dumbbell size={15} /> {t.exercises} exercises
                  </span>
                  <span>
                    <Layers size={15} /> {t.sets} sets
                  </span>
                  <span>
                    <Timer size={15} /> ~{t.minutes} min
                  </span>
                  {t.cardio?.required && (
                    <span>
                      <HeartPulse size={15} /> cardio {t.cardio.minMinutes}–{t.cardio.maxMinutes} min
                    </span>
                  )}
                </div>
                <div className="row-wrap">
                  <Link href={`/workout/live?templateId=${t.templateId}`} className="btn btn-primary btn-lg">
                    <Play size={18} /> Start {t.name}
                  </Link>
                  <Link href={`/program/${t.templateId}`} className="btn btn-ghost">
                    Review exercises
                  </Link>
                </div>
              </>
            ) : (
              <>
                <h2 className={styles.bigTitle}>{d.todayClosed ? `Gym closed: ${d.todayClosed}` : 'Rest day'}</h2>
                <p className="small muted">Nothing is planned today. If you want to train anyway, pick any session below.</p>
              </>
            )}
          </Card>
        )}

        <section>
          <h2 className="section-title">Start a session</h2>
          <div className={styles.templates}>
            {program.templates.map((tpl) => {
              const days = daysFor(tpl._id);
              return (
                <Link key={tpl._id} href={`/workout/live?templateId=${tpl._id}`} className={styles.template}>
                  <div className={styles.tplText}>
                    <strong>{tpl.name}</strong>
                    <span className="xs muted">
                      {exerciseCount(tpl)} exercises · {plannedSets(tpl)} sets · ~{estimateMinutes(tpl)} min
                    </span>
                    <span className="xs faint">{days.length ? days.join(', ') : 'Not scheduled this mode'}</span>
                  </div>
                  <span className={styles.play}>
                    <Play size={16} />
                  </span>
                </Link>
              );
            })}
            <Link href="/workout/live?empty=1" className={`${styles.template} ${styles.freestyle}`}>
              <div className={styles.tplText}>
                <strong>Freestyle workout</strong>
                <span className="xs muted">Start empty and add exercises as you go</span>
              </div>
              <span className={styles.play}>
                <Plus size={16} />
              </span>
            </Link>
          </div>
        </section>

        <section>
          <div className="between">
            <h2 className="section-title">Recent sessions</h2>
            <Link href="/history" className={styles.more}>
              <History size={13} aria-hidden /> Full history
            </Link>
          </div>
          {!recent.data?.workouts?.length ? (
            <EmptyState icon={History} title="No sessions yet">
              Your logged workouts appear here with an option to repeat them.
            </EmptyState>
          ) : (
            <ul className={styles.recent}>
              {recent.data.workouts.map((w) => (
                <li key={w._id}>
                  <Link href={`/workout/${w._id}`} className={styles.recentMain}>
                    <span className={styles.date}>
                      <b>{fmtDate(w.dateKey, { day: 'numeric' })}</b>
                      {fmtDate(w.dateKey, { month: 'short' })}
                    </span>
                    <span className="grow" style={{ minWidth: 0 }}>
                      <strong className="small">{w.templateName}</strong>
                      {w.prCount > 0 && (
                        <span className="badge badge-green" style={{ marginLeft: 8 }}>
                          <Trophy size={11} /> {w.prCount} PR
                        </span>
                      )}
                      <span className="xs muted truncate" style={{ display: 'block' }}>
                        {fmtDuration(w.durationSec)} · {w.totals?.workingSets || 0} sets · {w.exerciseNames.slice(0, 3).join(', ')}
                        {w.exerciseNames.length > 3 ? '…' : ''}
                      </span>
                    </span>
                    <ChevronRight size={16} className="faint" />
                  </Link>
                  <Link href={`/workout/live?sessionId=${w._id}`} className={styles.repeat} aria-label={`Repeat ${w.templateName} from ${fmtDate(w.dateKey)}`}>
                    <Repeat size={15} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
