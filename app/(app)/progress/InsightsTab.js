'use client';
import Link from 'next/link';
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarCheck, CalendarDays, Dumbbell, Gauge, Scale, TrendingUp } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { CardsSkeleton, EmptyState, ErrorState } from '@/components/ui/Feedback';
import { Sparkline } from '@/components/charts/Charts';
import InsightList from '@/components/app/InsightList';
import { useApi } from '@/lib/client/useApi';
import { useUnits } from '@/components/app/ProfileContext';
import { fmtDate, fmtDuration } from '@/lib/dates';
import { fmtNumber, fmtWeight, kgToDisplay } from '@/lib/units';
import styles from './insights.module.css';

const signed = (v, d = 0) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmtNumber(Math.abs(v), d)}`;

function Section({ title, icon, data, action, children, note }) {
  return (
    <Card title={title} icon={icon} action={action} tight>
      <div className="stack">
        {children}
        <InsightList items={data.items} columns={1} />
        {data.needs && <p className={styles.needs}>{data.needs}</p>}
        {note && <p className="xs muted">{note}</p>}
      </div>
    </Card>
  );
}

function Week({ week, u }) {
  const { now, before, plan } = week;
  const cells = [
    { label: 'Planned sessions done', value: plan.planned ? `${plan.completed} of ${plan.planned}` : '—', sub: plan.planned ? `Planned up to today${plan.extra ? `, plus ${plan.extra} extra` : ''}` : 'No planned day yet this week' },
    { label: 'Sessions', value: now.sessions, diff: before && now.sessions - before.sessions },
    { label: 'Working sets', value: fmtNumber(now.workingSets), diff: before && now.workingSets - before.workingSets },
    { label: `Volume (${u})`, value: fmtNumber(kgToDisplay(now.volumeKg, u)), diff: before && Math.round(kgToDisplay(now.volumeKg - before.volumeKg, u)) },
    { label: 'Time trained', value: fmtDuration(now.durationSec) },
    { label: 'New records', value: now.prs },
  ];
  return (
    <Card title="This week" icon={CalendarDays} action={<span className="xs muted">Since {fmtDate(week.from, { weekday: 'long', day: 'numeric', month: 'short' })}</span>} tight>
      <dl className={styles.week}>
        {cells.map((c) => (
          <div key={c.label}>
            <dt>{c.label}</dt>
            <dd>{c.value}</dd>
            <span className="xs muted">{c.diff != null && c.diff !== false ? (c.diff === 0 ? 'Same as last week' : `${signed(c.diff)} vs last week`) : c.sub}</span>
          </div>
        ))}
      </dl>
      <p className="xs muted" style={{ marginTop: 12 }}>
        {before ? 'Compared with the same days of last week.' : 'No sessions on the same days of last week to compare with.'}
      </p>
    </Card>
  );
}

function Strength({ rows, u }) {
  return (
    <ul className={styles.lifts}>
      {rows.map((r) => (
        <li key={r.id}>
          <Link href={`/exercises/${r.id}`}>
            <span className={styles.liftName}>{r.name}</span>
            <span className={styles.spark}>
              <Sparkline data={r.points} height={30} />
            </span>
            <span className={styles.liftNum}>
              <b>
                {fmtWeight(r.from.value, u)} → {fmtWeight(r.to.value, u)} {u}
              </b>
              <span className="xs muted">
                {r.diff === 0 ? 'no change' : `${r.pct > 0 ? '+' : r.pct < 0 ? '−' : ''}${Math.abs(r.pct)}%`} · {r.points.length} sessions
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const GROUPS = [
  { key: 'improving', label: 'Improving', icon: ArrowUpRight, tone: 'up' },
  { key: 'steady', label: 'About the same', icon: ArrowRight, tone: 'flat' },
  { key: 'declining', label: 'Below earlier sessions', icon: ArrowDownRight, tone: 'down' },
];

function Trends({ groups, waiting }) {
  const shown = GROUPS.filter((g) => groups[g.key].length);
  if (!shown.length) return null;
  return (
    <div className={styles.groups}>
      {shown.map((g) => (
        <div key={g.key}>
          <span className={`${styles.groupHead} ${styles[g.tone]}`}>
            <g.icon size={15} aria-hidden /> {g.label} <b>{groups[g.key].length}</b>
          </span>
          <ul>
            {groups[g.key].map((x) => (
              <li key={x.id}>
                <Link href={`/exercises/${x.id}`} className="small">
                  {x.name}
                </Link>
                <span className="xs muted">
                  {x.from === x.to ? x.to : `${x.from} → ${x.to}`} · {x.sessions} sessions
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {waiting > 0 && (
        <p className="xs muted" style={{ gridColumn: '1 / -1' }}>
          {waiting} more {waiting === 1 ? 'exercise needs' : 'exercises need'} at least 3 comparable sessions before a trend is shown.
        </p>
      )}
    </div>
  );
}

export default function InsightsTab() {
  const u = useUnits();
  const { data, error, loading, reload } = useApi('/api/insights/report');
  if (loading) return <CardsSkeleton count={4} h={220} />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  const r = data.report;

  if (!r.sessions)
    return (
      <EmptyState icon={CalendarCheck} title="More workout records are needed" action={<Link href="/workout" className="btn btn-primary btn-sm">Go to Workout</Link>}>
        Smart insights are worked out from your own logged sets. Trends start to appear after about three sessions of the same exercise.
      </EmptyState>
    );

  return (
    <div className="stack-lg">
      <p className="small muted" style={{ maxWidth: '74ch' }}>
        From {r.sessions} {r.sessions === 1 ? 'session' : 'sessions'} since {fmtDate(r.from, { day: 'numeric', month: 'long' })}, at most three months back. Measured means it was logged, Estimate is calculated, Suggestion is yours to accept or ignore. Nothing here changes your programme.
      </p>
      <Week week={r.week} u={u} />
      <div className={styles.cols}>
        <Section title="Strength over 3 months" icon={TrendingUp} data={r.strength} action={<Link href="/progress?tab=strength" className="xs muted">Charts</Link>} note={r.strength.rows.length ? 'Estimated 1RM from the first to the latest session in the period.' : null}>
          {r.strength.rows.length > 0 && <Strength rows={r.strength.rows} u={u} />}
        </Section>
        <Section title="Muscle balance" icon={Scale} data={r.muscles} action={<Link href="/progress?tab=muscles" className="xs muted">Muscles</Link>} />
      </div>
      <Section title="Exercise progress" icon={Dumbbell} data={r.exercises}>
        <Trends groups={r.exercises.groups} waiting={r.exercises.waiting} />
      </Section>
      <div className={styles.cols}>
        <Section title="Consistency" icon={CalendarCheck} data={r.consistency} />
        <Section title="Training load" icon={Gauge} data={r.load} action={<Link href="/recovery" className="xs muted">Recovery</Link>} note="These describe your training and your own check-ins. The app does not measure recovery." />
      </div>
    </div>
  );
}
