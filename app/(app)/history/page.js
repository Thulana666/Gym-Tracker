'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Play, Trophy, CalendarClock, Moon, Search, Repeat, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input, Select, Segmented } from '@/components/ui/Form';
import { PageHeader, ErrorState, Skeleton, EmptyState } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import ShareButton from '@/components/app/ShareButton';
import { useApi, invalidate } from '@/lib/client/useApi';
import { post, api } from '@/lib/client/api';
import { useUnits, useModeName } from '@/components/app/ProfileContext';
import { todayKey, startOfMonth, startOfWeek, addDays, addMonths, parseKey, fmtDate, fmtDuration, daysInMonth } from '@/lib/dates';
import { kgToDisplay, fmtNumber } from '@/lib/units';
import { gymClosed } from '@/lib/schedule';
import { periodCard } from '@/lib/calc/shareCards';
import { POYA_THROUGH } from '@/data/poya';
import styles from './history.module.css';

const WEEK_HEAD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const STATUS_LABEL = { completed: 'Completed', pr: 'Completed with a record', missed: 'Missed', rest: 'Rest', closed: 'Gym closed', planned: 'Planned', none: 'Before you started' };

function useRange(view, anchor) {
  return useMemo(() => {
    if (view === 'week') {
      const from = startOfWeek(anchor);
      return { from, to: addDays(from, 6) };
    }
    const first = startOfMonth(anchor);
    const from = startOfWeek(first);
    const last = addDays(first, daysInMonth(first) - 1);
    const to = addDays(startOfWeek(last), 6);
    return { from, to };
  }, [view, anchor]);
}

function DaySheet({ day, today, templates, onClose, onChanged }) {
  const modeName = useModeName();
  const toast = useToast();
  const u = useUnits();
  const [moveTo, setMoveTo] = useState('');
  const [swapTo, setSwapTo] = useState('');
  const [busy, setBusy] = useState(false);
  if (!day) return null;
  const future = day.dateKey >= today;
  const run = async (fn, msg) => {
    setBusy(true);
    try {
      await fn();
      toast.success(msg);
      invalidate('/api/');
      onChanged();
      onClose();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  const setDay = (templateId, note) => post('/api/schedule', { dateKey: day.dateKey, templateId, note });

  return (
    <Modal open onClose={onClose} title={fmtDate(day.dateKey, { weekday: 'long', day: 'numeric', month: 'long' })} size="sm">
      <div className="stack">
        <div className="row-wrap">
          <span className={`${styles.legendDot} ${styles[day.status]}`} aria-hidden />
          <span className="small">{STATUS_LABEL[day.status]}</span>
          <span className="xs muted">· {modeName(day.mode)}</span>
          {day.overridden && <span className="badge">Changed for this day</span>}
        </div>

        {day.closed && !day.sessions.length && (
          <p className="small">
            <b>{day.closed}.</b> {day.planned ? 'The gym is closed, but you put a session on this day.' : 'The gym is closed, so this is a rest day.'}
          </p>
        )}

        {day.sessions.map((s) => (
          <Link key={s._id} href={`/workout/${s._id}`} className={styles.sessionRow}>
            <div className="grow">
              <strong className="small">{s.templateName}</strong>
              <p className="xs muted">
                {fmtDuration(s.durationSec)} · {s.totals?.workingSets || 0} sets · {fmtNumber(kgToDisplay(s.totals?.volumeKg || 0, u))} {u}
              </p>
            </div>
            {s.prCount > 0 && (
              <span className="badge badge-green">
                <Trophy size={11} /> {s.prCount}
              </span>
            )}
            <ChevronRight size={16} className="faint" />
          </Link>
        ))}

        {day.planned && !day.sessions.length && (
          <p className="small">
            Planned: <b>{day.planned.name}</b>
          </p>
        )}
        {day.status === 'missed' && (
          <p className="xs muted">Plans change. If this was a deliberate rest day, mark it so it is not counted as missed.</p>
        )}

        {day.dateKey === today && day.planned && !day.sessions.length && (
          <Link href={`/workout/live?templateId=${day.planned.id}`} className="btn btn-primary">
            <Play size={16} /> Start {day.planned.name}
          </Link>
        )}

        {!day.sessions.length && (
          <div className="stack-sm">
            <div className="divider" />
            {day.planned && future && (
              <div className={styles.actionRow}>
                <Input label="Move this session to" type="date" min={today} value={moveTo} onChange={(e) => setMoveTo(e.target.value)} />
                <Button
                  variant="glass"
                  icon={CalendarClock}
                  disabled={!moveTo || busy}
                  onClick={() => run(() => post('/api/schedule/reschedule', { from: day.dateKey, to: moveTo }), `Moved to ${fmtDate(moveTo, { weekday: 'long', day: 'numeric', month: 'short' })}.`)}
                >
                  Move
                </Button>
              </div>
            )}
            {gymClosed(moveTo) && (
              <p className="xs" style={{ color: 'var(--amber)' }}>
                The gym is closed that day ({gymClosed(moveTo)}).
              </p>
            )}
            {(future || day.status === 'missed') && (
              <div className={styles.actionRow}>
                <Select
                  label={day.planned ? 'Do a different session' : 'Plan a session'}
                  value={swapTo}
                  onChange={(e) => setSwapTo(e.target.value)}
                  options={[{ value: '', label: 'Choose…' }, ...templates.map((t) => ({ value: String(t._id), label: t.name }))]}
                />
                <Button variant="glass" icon={Repeat} disabled={!swapTo || busy} onClick={() => run(() => setDay(swapTo, 'Changed in calendar'), 'Day updated.')}>
                  Set
                </Button>
              </div>
            )}
            {day.planned && (future || day.status === 'missed') && (
              <Button variant="ghost" icon={Moon} disabled={busy} onClick={() => run(() => setDay(null, 'Rest day'), 'Marked as a rest day.')}>
                Make it a rest day
              </Button>
            )}
            {day.overridden && (
              <Button variant="ghost" icon={X} disabled={busy} onClick={() => run(() => api(`/api/schedule?dateKey=${day.dateKey}`, { method: 'DELETE' }), 'Back to the regular schedule.')}>
                Undo the change for this day
              </Button>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

export default function HistoryPage() {
  const today = todayKey();
  const u = useUnits();
  const [view, setView] = useState('month');
  const [anchor, setAnchor] = useState(today);
  const [open, setOpen] = useState(null);
  const [q, setQ] = useState('');
  const { from, to } = useRange(view, anchor);
  const cal = useApi(`/api/schedule?from=${from}&to=${to}`);
  const prog = useApi('/api/program');
  const search = q.trim().length >= 2 ? `/api/workouts?limit=40&q=${encodeURIComponent(q.trim())}` : `/api/workouts?limit=40&from=${from}&to=${to}`;
  const list = useApi(search);

  const step = (dir) => setAnchor((a) => (view === 'week' ? addDays(a, dir * 7) : addMonths(startOfMonth(a), dir)));
  const monthOf = startOfMonth(anchor).slice(0, 7);
  const days = cal.data?.days || [];
  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));

  const counts = days.reduce((acc, d) => {
    if (view === 'month' && !d.dateKey.startsWith(monthOf)) return acc;
    acc[d.status] = (acc[d.status] || 0) + 1;
    return acc;
  }, {});

  const title =
    view === 'week'
      ? `${fmtDate(from, { day: 'numeric', month: 'short' })} – ${fmtDate(to, { day: 'numeric', month: 'short', year: 'numeric' })}`
      : parseKey(startOfMonth(anchor)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  return (
    <div className="page">
      <PageHeader eyebrow="History" title="Calendar" subtitle="Every logged session, with the plan alongside." />

      <div className={styles.bar}>
        <div className="row">
          <Button size="sm" variant="ghost" icon={ChevronLeft} onClick={() => step(-1)} aria-label={view === 'week' ? 'Previous week' : 'Previous month'} />
          <h2 className={styles.title}>{title}</h2>
          <Button size="sm" variant="ghost" icon={ChevronRight} onClick={() => step(1)} aria-label={view === 'week' ? 'Next week' : 'Next month'} />
          {!(from <= today && today <= to) && (
            <Button size="sm" variant="ghost" onClick={() => setAnchor(today)}>
              Today
            </Button>
          )}
        </div>
        <div className="row">
          <Segmented
            size="sm"
            ariaLabel="Calendar view"
            options={[
              { value: 'month', label: 'Month' },
              { value: 'week', label: 'Week' },
            ]}
            value={view}
            onChange={setView}
          />
          <ShareButton size="sm" card={periodCard({ days: view === 'week' ? days : days.filter((d) => d.dateKey.startsWith(monthOf)), view, today, units: u })} />
        </div>
      </div>

      <div className={styles.legend} aria-label="Legend">
        {[
          ['completed', 'Completed'],
          ['pr', 'Record set'],
          ['missed', 'Missed'],
          ['rest', 'Rest'],
          ['closed', 'Gym closed'],
          ['planned', 'Planned'],
        ].map(([k, l]) => (
          <span key={k}>
            <span className={`${styles.legendDot} ${styles[k]}`} aria-hidden />
            {l}
            {counts[k] ? <b> {counts[k]}</b> : null}
          </span>
        ))}
      </div>
      {to > POYA_THROUGH && (
        <p className="xs muted" style={{ marginBottom: 14 }}>
          Poya days after {fmtDate(POYA_THROUGH, { month: 'long', year: 'numeric' })} are not in the calendar yet. Sri Lanka announces them a year at a time.
        </p>
      )}

      {cal.error && !cal.data ? (
        <ErrorState error={cal.error} onRetry={cal.reload} />
      ) : !cal.data ? (
        <Skeleton h={view === 'week' ? 180 : 460} r={20} />
      ) : view === 'month' ? (
        <div className={styles.month} role="grid" aria-label={title}>
          <div className={styles.head} role="row">
            {WEEK_HEAD.map((d) => (
              <span key={d} role="columnheader">
                {d}
              </span>
            ))}
          </div>
          {weeks.map((wk) => (
            <div key={wk[0].dateKey} className={styles.row} role="row">
              {wk.map((d) => {
                const out = !d.dateKey.startsWith(monthOf);
                return (
                  <button
                    key={d.dateKey}
                    type="button"
                    role="gridcell"
                    className={`${styles.cell} ${styles[d.status]} ${out ? styles.out : ''} ${d.dateKey === today ? styles.today : ''}`}
                    onClick={() => setOpen(d)}
                    aria-label={`${fmtDate(d.dateKey, { weekday: 'long', day: 'numeric', month: 'long' })}: ${STATUS_LABEL[d.status]}${d.planned ? `, ${d.planned.name}` : d.closed ? `, ${d.closed}` : ''}`}
                  >
                    <span className={styles.num}>{Number(d.dateKey.slice(8))}</span>
                    {d.status === 'pr' && <Trophy size={12} className={styles.trophy} aria-hidden />}
                    <span className={styles.label}>{d.sessions[0]?.templateName || d.planned?.name || (d.closed ? 'Gym closed' : '')}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        <div className={styles.week}>
          {days.map((d) => (
            <button key={d.dateKey} type="button" className={`${styles.weekDay} ${styles[d.status]} ${d.dateKey === today ? styles.today : ''}`} onClick={() => setOpen(d)}>
              <span className={styles.weekHead}>
                <b>{fmtDate(d.dateKey, { weekday: 'short' })}</b> {fmtDate(d.dateKey, { day: 'numeric', month: 'short' })}
              </span>
              <span className="xs muted">{STATUS_LABEL[d.status]}</span>
              {d.sessions.map((s) => (
                <span key={s._id} className={styles.weekSession}>
                  <strong className="small">{s.templateName}</strong>
                  <span className="xs muted">
                    {fmtDuration(s.durationSec)} · {s.totals?.workingSets || 0} sets
                  </span>
                  <span className="xs muted">
                    {fmtNumber(kgToDisplay(s.totals?.volumeKg || 0, u))} {u}
                  </span>
                  {s.prCount > 0 && (
                    <span className="badge badge-green">
                      <Trophy size={11} /> {s.prCount} record{s.prCount > 1 ? 's' : ''}
                    </span>
                  )}
                </span>
              ))}
              {!d.sessions.length && (d.planned || d.closed) && <span className="small">{d.planned?.name || d.closed}</span>}
            </button>
          ))}
        </div>
      )}

      <section style={{ marginTop: 28 }}>
        <div className="between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <h2 className="section-title">{q.trim().length >= 2 ? 'Search results' : 'Sessions in this view'}</h2>
          <label className={styles.search}>
            <Search size={15} aria-hidden />
            <input className="input" type="search" placeholder="Search by session, exercise or note" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search workouts" />
          </label>
        </div>
        {list.loading ? (
          <div aria-busy="true" aria-label="Loading">
            <Skeleton h={120} r={16} />
          </div>
        ) : !list.data?.workouts?.length ? (
          <EmptyState title={q.trim().length >= 2 ? 'No matches' : 'No sessions here'}>
            {q.trim().length >= 2 ? 'Try an exercise name such as “squat”.' : 'Logged workouts in this period appear here.'}
          </EmptyState>
        ) : (
          <ul className={styles.list}>
            {list.data.workouts.map((w) => (
              <li key={w._id}>
                <Link href={`/workout/${w._id}`} className={styles.sessionRow}>
                  <span className={styles.date}>
                    <b>{fmtDate(w.dateKey, { day: 'numeric' })}</b>
                    {fmtDate(w.dateKey, { month: 'short' })}
                  </span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <strong className="small">{w.templateName}</strong>
                    <p className="xs muted truncate">
                      {fmtDuration(w.durationSec)} · {w.totals?.workingSets || 0} sets · {fmtNumber(kgToDisplay(w.totals?.volumeKg || 0, u))} {u} · {w.exerciseNames.join(', ')}
                    </p>
                  </div>
                  {w.prCount > 0 && (
                    <span className="badge badge-green">
                      <Trophy size={11} /> {w.prCount}
                    </span>
                  )}
                  <ChevronRight size={16} className="faint" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {open && (
        <DaySheet
          day={open}
          today={today}
          templates={prog.data?.program?.templates || []}
          onClose={() => setOpen(null)}
          onChanged={() => {
            cal.reload();
            list.reload();
          }}
        />
      )}
    </div>
  );
}
