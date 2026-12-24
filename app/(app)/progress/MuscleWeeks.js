'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, CalendarDays, Scale } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { CardsSkeleton, ErrorState } from '@/components/ui/Feedback';
import { Segmented, Select } from '@/components/ui/Form';
import { ChartFrame, ColumnChart } from '@/components/charts/Charts';
import ShareButton from '@/components/app/ShareButton';
import { useApi } from '@/lib/client/useApi';
import { musclesCard } from '@/lib/calc/shareCards';
import { CORE_MUSCLES, attention, muscleOf, tally, weekWindow, weeklyTrend } from '@/lib/calc/muscles';
import { MUSCLES, MUSCLE_LABEL } from '@/lib/constants';
import { addDays, fmtDate, rangeKeys, startOfWeek } from '@/lib/dates';
import { fmtNumber, round } from '@/lib/units';
import styles from './muscles.module.css';

const SPLIT = [
  { key: 'direct', label: 'Direct', unit: 'sets' },
  { key: 'indirect', label: 'Indirect (estimate)', unit: 'sets' },
];
const sets = (v) => fmtNumber(v, 1);
const day = (k) => fmtDate(k, { day: 'numeric', month: 'short' });
const signed = (v) => (v > 0 ? `+${sets(v)}` : v < 0 ? `−${sets(-v)}` : 'same');

function WeekNav({ week, first, current, partial, onChange }) {
  return (
    <div className={styles.weekNav}>
      <button type="button" onClick={() => onChange(addDays(week, -7))} disabled={week <= first} aria-label="Previous week">
        <ChevronLeft size={18} />
      </button>
      <span aria-live="polite">
        <strong className="small">
          {day(week)} – {day(addDays(week, 6))}
        </strong>
        <span className="xs muted">{week === current ? (partial ? 'This week so far' : 'This week') : week === addDays(current, -7) ? 'Last week' : ''}</span>
      </span>
      <button type="button" onClick={() => onChange(addDays(week, 7))} disabled={week >= current} aria-label="Next week">
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

/** Muscles × weekdays: which days each muscle was trained directly, and with how many sets. */
function DayGrid({ rows, week, today }) {
  const days = rangeKeys(week, addDays(week, 6));
  const most = Math.max(1, ...rows.flatMap((r) => Object.values(r.byDay)));
  return (
    <div className={styles.gridWrap}>
      <table className={styles.grid}>
        <thead>
          <tr>
            <th scope="col">Muscle</th>
            {days.map((d) => (
              <th key={d} scope="col" className={d === today ? styles.todayCol : ''}>
                <abbr title={fmtDate(d, { weekday: 'long', day: 'numeric', month: 'short' })}>{fmtDate(d, { weekday: 'narrow' })}</abbr>
              </th>
            ))}
            <th scope="col">Days</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.muscle}>
              <th scope="row">{r.label}</th>
              {days.map((d) => (
                <td key={d}>
                  <span className={styles.heat} style={{ '--heat': r.byDay[d] ? 0.16 + 0.64 * (r.byDay[d] / most) : 0 }}>
                    {r.byDay[d] || ''}
                  </span>
                </td>
              ))}
              <td className={styles.days}>
                {r.days}
                {r.daysBefore !== r.days && <span className="xs muted"> was {r.daysBefore}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Attention({ log, today }) {
  const a = useMemo(() => attention(log, today), [log, today]);
  if (!a.ready)
    return (
      <p className="small muted">
        Comparing muscle groups needs at least 4 training days spread over 2 weeks. You have {a.trained} in the last 4 weeks.
      </p>
    );
  const rows = (list) =>
    list.map((r) => (
      <li key={r.muscle}>
        <span className="small">{MUSCLE_LABEL[r.muscle]}</span>
        <b>{round(r.perWeek, 1)}</b>
        <span className="xs muted">
          {r.daysSince == null ? 'no direct sets in the last 6 months' : `${round(r.directPerWeek, 1)} direct · last trained ${r.daysSince === 0 ? 'today' : `${r.daysSince} day${r.daysSince === 1 ? '' : 's'} ago`}`}
        </span>
      </li>
    ));
  return (
    <div className="grid-2" style={{ columnGap: 40 }}>
      <div>
        <span className="eyebrow">Relatively more</span>
        {a.more.length ? <ul className={styles.attention}>{rows(a.more)}</ul> : <p className="small muted">No muscle group stands out above the others.</p>}
      </div>
      <div>
        <span className="eyebrow">Relatively less</span>
        {a.less.length ? <ul className={styles.attention}>{rows(a.less)}</ul> : <p className="small muted">No muscle group falls far below the others.</p>}
      </div>
      <p className="xs muted" style={{ gridColumn: '1 / -1' }}>
        Sets per week over the last 4 weeks, estimated indirect work included. More means at least 1.5 times the middle of your own muscle groups ({round(a.middle, 1)}), less means half of it or below. This compares you with yourself; it is not a target.
      </p>
    </div>
  );
}

export default function MuscleWeeks() {
  const { data, error, loading, reload } = useApi('/api/analytics/muscles');
  const [picked, setPicked] = useState(null);
  const [muscle, setMuscle] = useState('chest');
  const [weeks, setWeeks] = useState(12);

  const log = data?.log;
  const today = data?.today;
  const current = today ? startOfWeek(today) : null;
  const first = log?.days.length ? startOfWeek(log.days[0].dateKey) : current;
  const week = picked && picked >= first && picked <= current ? picked : current;

  const view = useMemo(() => {
    if (!log) return null;
    const win = weekWindow(week, today);
    const now = tally(log, win.from, win.to);
    const before = tally(log, win.prevFrom, win.prevTo);
    const rows = MUSCLES.filter((m) => m.key !== 'cardio' && (CORE_MUSCLES.includes(m.key) || now.muscles[m.key] || before.muscles[m.key])).map((m) => {
      const row = muscleOf(now, m.key);
      const prev = muscleOf(before, m.key);
      return { ...row, muscle: m.key, label: m.label, change: row.total - prev.total, daysBefore: prev.days, sharePct: Math.round(row.share * 100) };
    });
    return { win, rows, trained: now.total > 0, hadBefore: before.total > 0 };
  }, [log, week, today]);

  const from = current ? addDays(current, -7 * (weeks - 1)) : null;
  const trend = useMemo(() => (log ? weeklyTrend(log, muscle, from < first ? first : from, today) : []), [log, muscle, from, first, today]);

  if (loading) return <CardsSkeleton count={2} h={320} />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;
  if (!log.days.length) return null;

  const { win, rows, trained, hadBefore } = view;
  const bars = [...rows].sort((a, b) => b.total - a.total);
  const against = win.partial ? 'the same days last week' : 'the week before';

  return (
    <>
      <div className="between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <h2 className="section-title">Week by week</h2>
        <div className="row">
          <WeekNav week={week} first={first} current={current} partial={win.partial} onChange={setPicked} />
          <ShareButton small card={musclesCard({ from: win.from, to: win.to, rows: rows.map((r) => ({ label: r.label, sets: r.direct })), trainingDays: log.days.filter((d) => d.dateKey >= win.from && d.dateKey <= win.to).length })} />
        </div>
      </div>

      <div className={styles.cols}>
        <Card tight>
          <ChartFrame
            title="Sets this week"
            caption="Direct sets are recorded. Indirect sets are an estimate from each exercise's share per helping muscle."
            data={trained ? bars : []}
            columns={[
              { key: 'label', label: 'Muscle' },
              { key: 'direct', label: 'Direct', align: 'right', format: sets },
              { key: 'indirect', label: 'Indirect', align: 'right', format: sets },
              { key: 'total', label: 'Effective', align: 'right', format: sets },
              { key: 'sharePct', label: 'Share', align: 'right', format: (v) => `${v}%` },
              ...(hadBefore ? [{ key: 'change', label: `vs ${against}`, align: 'right', format: signed }] : []),
            ]}
            empty={<p className="small muted" style={{ padding: '40px 0', textAlign: 'center' }}>No working sets logged in this week.</p>}
          >
            <ColumnChart data={bars} xKey="label" layout="vertical" stacked height={bars.length * 28 + 60} series={SPLIT} formatValue={sets} />
          </ChartFrame>
          {trained && (
            <ul className={styles.shareList} aria-label="Share of the week's effective sets">
              {bars.filter((r) => r.total > 0).slice(0, 5).map((r) => (
                <li key={r.muscle}>
                  <span className="xs">
                    {r.label} <b>{r.sharePct}%</b>
                  </span>
                  {hadBefore && <span className="xs muted">{signed(r.change)}</span>}
                </li>
              ))}
            </ul>
          )}
          {trained && <p className="xs muted">Share of the week&apos;s effective sets{hadBefore ? `, and the change in sets against ${against}` : ''}.</p>}
        </Card>

        <Card title="Days trained" icon={CalendarDays} tight>
          <DayGrid rows={rows} week={week} today={today} />
          <p className="xs muted" style={{ marginTop: 10 }}>
            Direct sets per day. “Was” is the number of days in {against}.
          </p>
        </Card>
      </div>

      <Card tight>
        <ChartFrame
          title={`${MUSCLE_LABEL[muscle]} over time`}
          caption="Sets per week, oldest to newest. The last column is the week in progress."
          data={trend}
          columns={[
            { key: 'period', label: 'Week of', format: day },
            { key: 'direct', label: 'Direct', align: 'right', format: sets },
            { key: 'indirect', label: 'Indirect', align: 'right', format: sets },
            { key: 'days', label: 'Days', align: 'right' },
          ]}
          actions={
            <Segmented
              size="sm"
              ariaLabel="Weeks shown"
              options={[
                { value: 12, label: '12 weeks' },
                { value: 26, label: '26 weeks' },
              ]}
              value={weeks}
              onChange={setWeeks}
            />
          }
        >
          <div className={styles.pick}>
            <Select aria-label="Muscle group" value={muscle} onChange={(e) => setMuscle(e.target.value)} options={MUSCLES.filter((m) => m.key !== 'cardio').map((m) => ({ value: m.key, label: m.label }))} />
          </div>
          <ColumnChart data={trend} xKey="period" stacked height={240} series={SPLIT} formatX={day} formatValue={sets} />
        </ChartFrame>
      </Card>

      <Card title="Balance, last 4 weeks" icon={Scale} tight action={<Link href="/progress?tab=insights" className="xs muted">Smart insights</Link>}>
        <Attention log={log} today={today} />
      </Card>
    </>
  );
}
