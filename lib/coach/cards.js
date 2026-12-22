// The Smart Insights cards beside the chat. Each one is worked out from stored records, shows the
// numbers behind it, and exists only when there is something to show. Nothing here is AI-written.
import { MUSCLE_LABEL } from '../constants.js';
import { PR_LABEL } from '../calc/prs.js';
import { fmtDate, fmtDuration } from '../dates.js';
import { fmtNumber, kgToDisplay, round } from '../units.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const signed = (n, unit = '') => `${n > 0 ? '+' : ''}${n}${unit}`;

const RANK = ['weight', 'e1rm', 'reps', 'volume'];
/** Record events as one entry per exercise and day, the most telling record first. */
export function groupRecords(events) {
  const groups = new Map();
  for (const e of events) {
    const key = `${e.dateKey}|${e.exerciseId}`;
    if (!groups.has(key)) groups.set(key, { dateKey: e.dateKey, exerciseId: String(e.exerciseId), exerciseName: e.exerciseName, events: [] });
    groups.get(key).events.push(e);
  }
  return [...groups.values()].map((g) => ({ ...g, events: g.events.sort((a, b) => RANK.indexOf(a.type) - RANK.indexOf(b.type)) }));
}

/** True when the last session beat the first by two reps or more, so the lift is not stuck. */
const moreReps = (t) => {
  const reps = (s) => Number(/(\d+)(?: reps)?$/.exec(s || '')?.[1]);
  return reps(t.to) - reps(t.from) >= 2;
};

/**
 * @param report    output of buildReport
 * @param lastWeek  { from, to, now, before }: summarize() of the last full week and the one before
 * @param plan      planVsDone over the last four weeks
 * @param balance   { rows: [{ muscle, direct, indirect }], ready, more, less }, sets per week
 * @param records   strength records (weight, estimated 1RM, reps) of the last 30 days, newest first
 * @param next      programme items ready for more weight
 * @param weights   [{ dateKey, value, avg }] body weight, oldest first
 * @param trainingOnly  the chat gets no body weight or check-ins, so no question about them is offered
 */
export function buildCards({ report, lastWeek, plan, balance, records = [], next = [], weights = [], profile = {}, today, trainingOnly = false }) {
  const u = profile.units === 'lb' ? 'lb' : 'kg';
  const kg = (v) => `${round(kgToDisplay(v, u), 1)} ${u}`;
  const cards = [];
  const add = (card) => cards.push(card);

  const { week } = report;
  const useThis = week.now.sessions > 0;
  const now = useThis ? week.now : lastWeek?.now;
  const before = useThis ? week.before : lastWeek?.before?.sessions ? lastWeek.before : null;
  if (now?.sessions) {
    const versus = (a, b) => (b ? `${a} (${signed(a - b)})` : String(a));
    add({
      id: 'week',
      kind: 'measured',
      tone: 'neutral',
      title: useThis ? 'This week so far' : 'Last week',
      value: useThis && week.plan.planned ? `${week.plan.completed} of ${week.plan.planned}` : String(now.sessions),
      unit: useThis && week.plan.planned ? 'planned sessions done' : now.sessions === 1 ? 'workout' : 'workouts',
      text: before ? `Compared with ${useThis ? 'the same days last week' : 'the week before'}.` : 'There is no earlier week to compare with yet.',
      rows: [
        { label: 'Workouts', value: versus(now.sessions, before?.sessions) },
        { label: 'Working sets', value: versus(now.workingSets, before?.workingSets) },
        { label: 'Volume', value: `${fmtNumber(kgToDisplay(now.volumeKg, u))} ${u}${before?.volumeKg ? ` (${signed(round(((now.volumeKg - before.volumeKg) / before.volumeKg) * 100, 0), '%')})` : ''}` },
        { label: 'Time', value: fmtDuration(now.durationSec) },
        { label: 'Records', value: String(now.prs) },
      ],
      href: '/progress?tab=insights',
      ask: useThis ? 'Write my training report for this week so far.' : 'Write my training report for last week.',
      askLabel: 'Write the full report',
    });
  }

  if (next.length) {
    add({
      id: 'next',
      kind: 'recommendation',
      tone: 'positive',
      title: next.length === 1 ? `${next[0].name} may be ready for more weight` : `${next.length} lifts may be ready for more weight`,
      text: 'Every working set reached the top of its rep range last time.',
      rows: next.slice(0, 6).map((n) => ({ label: n.name, value: `${n.from > 0 ? kg(n.from) : 'bodyweight'} → ${kg(n.to)}` })),
      href: '/progress?tab=overload',
      ask: next.length === 1 ? `Should I go up in weight on ${next[0].name} next time?` : 'Which of my lifts are ready for more weight, and what should I use next time?',
    });
  }

  const flat = report.exercises.groups.steady.filter((t) => t.sessions >= 4 && !t.heavier && !moreReps(t));
  const down = report.exercises.groups.declining;
  const stuck = [...down, ...flat];
  if (stuck.length) {
    add({
      id: 'plateau',
      kind: 'measured',
      tone: 'attention',
      title: stuck.length === 1 ? `${stuck[0].name} has stopped moving up` : `${stuck.length} lifts have stopped moving up`,
      text: 'Little or no change in weight and reps over their recent sessions. A few flat weeks are common.',
      rows: stuck.slice(0, 6).map((t) => ({ label: t.name, value: t.from === t.to ? `${t.to}, ${t.sessions} sessions` : `${t.from} → ${t.to}` })),
      href: '/progress?tab=insights',
      ask: `Why has my ${stuck[0].name} stopped improving, and what could I change?`,
    });
  }

  const lifts = report.strength.rows.filter((r) => r.pct > 0).sort((a, b) => b.pct - a.pct);
  if (lifts.length) {
    const top = lifts[0];
    add({
      id: 'strength',
      kind: 'estimate',
      tone: 'positive',
      title: `${top.name} is your fastest mover`,
      value: signed(top.pct, '%'),
      unit: `estimated 1RM since ${fmtDate(top.from.dateKey)}`,
      spark: top.points.map((p) => ({ dateKey: p.dateKey, value: round(kgToDisplay(p.value, u), 1) })),
      sparkUnit: u,
      rows: lifts.slice(0, 5).map((r) => ({ label: r.name, value: `${kg(r.from.value)} → ${kg(r.to.value)}` })),
      href: '/progress?tab=strength',
      ask: 'How much has my strength improved over the last three months?',
    });
  }

  // Each exercise once, with its newest record. Heavier weights come before extra reps.
  const byExercise = [...new Map(groupRecords(records).reverse().map((g) => [g.exerciseId, g])).values()].reverse();
  if (byExercise.length) {
    const value = (e) => (e.type === 'reps' ? `${e.reps} reps at ${kg(e.weightKg)}` : kg(e.value));
    const shown = byExercise.map((g) => ({ ...g, top: g.events[0] })).sort((a, b) => RANK.indexOf(a.top.type) - RANK.indexOf(b.top.type));
    add({
      id: 'records',
      kind: 'measured',
      tone: 'positive',
      title: 'New records',
      value: String(byExercise.length),
      unit: `${byExercise.length === 1 ? 'exercise' : 'exercises'} with a new best in 30 days`,
      rows: shown.slice(0, 6).map((g) => ({ label: `${g.exerciseName} · ${fmtDate(g.dateKey)}`, value: `${PR_LABEL[g.top.type]}: ${value(g.top)}` })),
      href: '/progress?tab=records',
      ask: 'What do my recent personal records say about my progress?',
    });
  }

  if (balance?.ready) {
    const names = (list) => list.map((x) => MUSCLE_LABEL[x.muscle]);
    const top = MUSCLE_LABEL[balance.rows[0].muscle];
    const less = names(balance.less);
    const say = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]);
    add({
      id: 'balance',
      kind: 'estimate',
      tone: less.length ? 'attention' : 'neutral',
      title: less.length ? `${say(less.slice(0, 3))} got the least work` : `${top} ${top.endsWith('s') ? 'get' : 'gets'} the most work`,
      text: 'Sets a week, averaged over the last 4 weeks. Indirect sets are muscles that assist another exercise.',
      bars: balance.rows.filter((r) => r.direct + r.indirect > 0).map((r) => ({ label: MUSCLE_LABEL[r.muscle], direct: round(r.direct, 1), indirect: round(r.indirect, 1) })),
      href: '/progress?tab=muscles',
      ask: less.length ? `Am I neglecting ${say(less.slice(0, 2)).toLowerCase()}, and how would I fit in more work?` : 'Is my weekly volume well spread across muscle groups?',
    });
  }

  if (plan?.planned >= 3) {
    const pct = Math.round((plan.completed / plan.planned) * 100);
    add({
      id: 'consistency',
      kind: 'measured',
      tone: pct >= 80 ? 'positive' : 'neutral',
      title: 'Consistency',
      value: `${pct}%`,
      unit: `of ${plural(plan.planned, 'planned session')} in 4 weeks`,
      text: plan.extra ? `Plus ${plural(plan.extra, 'extra session')} on days that were not planned.` : '',
      rows: plan.weeks.filter((w) => w.planned || w.done).map((w) => ({ label: `Week of ${fmtDate(w.period)}`, value: `${w.done} done, ${w.planned} planned` })),
      href: '/history',
      ask: 'How consistent have I been, and which days do I tend to miss?',
    });
  }

  if (weights.length >= 2) {
    const a = weights[0];
    const b = weights.at(-1);
    const target = profile.targetWeightKg;
    add({
      id: 'weight',
      kind: 'measured',
      tone: 'neutral',
      title: 'Body weight',
      value: kg(b.value),
      unit: `${signed(round(kgToDisplay(b.value, u) - kgToDisplay(a.value, u), 1), ` ${u}`)} since ${fmtDate(a.dateKey)}`,
      spark: weights.map((p) => ({ dateKey: p.dateKey, value: round(kgToDisplay(p.value, u), 1) })),
      sparkUnit: u,
      rows: [
        { label: '7-day average', value: kg(b.avg) },
        ...(target ? [{ label: 'Target', value: kg(target) }, { label: 'To target', value: signed(round(kgToDisplay(target, u) - kgToDisplay(b.value, u), 1), ` ${u}`) }] : []),
        { label: 'Weigh-ins', value: String(weights.length) },
      ],
      href: '/body',
      ask: trainingOnly ? undefined : 'Is my body weight moving in the right direction for my goal?',
    });
  }

  const watch = report.load.items.filter((i) => i.tone === 'attention');
  if (watch.length) {
    add({
      id: 'load',
      kind: watch.some((i) => i.kind === 'recommendation') ? 'recommendation' : 'measured',
      tone: 'attention',
      title: watch.length === 1 ? watch[0].title : 'Signs of a heavy stretch',
      text: watch.length === 1 ? watch[0].text : '',
      points: watch.length > 1 ? watch.slice(0, 4).map((i) => `${i.title}. ${i.text}`) : undefined,
      href: '/recovery',
      ask: trainingOnly ? 'Am I doing more training than usual, and should I ease off?' : 'Help me adjust my training for better recovery.',
    });
  }

  return cards;
}

/** Questions to start from, led by what the records show today. */
export function buildQuestions({ cards, sessionToday, workouts }) {
  const out = [];
  out.push(sessionToday ? `What should I aim for in today’s ${sessionToday} session?` : 'What should I train next according to my schedule?');
  if (!workouts) return [...out, 'How should I pick my starting weights?', 'What do you need me to log to give good advice?', 'How is my weekly programme structured?'];
  const by = Object.fromEntries(cards.map((c) => [c.id, c.ask]));
  for (const id of ['plateau', 'load', 'balance', 'next', 'strength', 'week']) if (by[id]) out.push(by[id]);
  for (const q of ['How is my bodybuilding progress?', 'Summarize my training this week.', 'Compare this month’s chest training with last month.', 'Am I training with too much volume?']) out.push(q);
  return [...new Set(out)].slice(0, 6);
}
