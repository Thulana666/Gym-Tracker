// The Smart Insights report. Every sentence is computed from stored workouts and says whether it
// is a measurement, an estimate or a suggestion. A section without enough data says what is missing.
import { summarize } from './analytics.js';
import { CORE_MUSCLES, attention, muscleDays, muscleOf, tally } from './muscles.js';
import { MIN_SESSIONS, classify, exerciseHistories, strengthRows } from './trends.js';
import { addDays, addMonths, diffDays, fmtDate, rangeKeys, startOfMonth, startOfWeek } from '../dates.js';
import { MUSCLE_LABEL } from '../constants.js';
import { kgToDisplay, round } from '../units.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const list = (names, max = 3) => {
  const shown = names.slice(0, max);
  const rest = names.length - shown.length;
  if (rest > 0) return `${shown.join(', ')} and ${rest} more`;
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}` : shown[0] || '';
};
const num = (v) => round(v, 2);
const say = (kind, tone, title, text, extra) => ({ kind, tone, title, text, ...extra });

/** Planned and logged days in a range; today's session stays open until it is logged. */
export function countPlan(days, from, to, today) {
  const out = { planned: 0, completed: 0, missed: 0, extra: 0 };
  for (const d of days || []) {
    if (d.dateKey < from || d.dateKey > to) continue;
    if (!d.planned) out.extra += d.done ? 1 : 0;
    else if (d.done) {
      out.planned += 1;
      out.completed += 1;
    } else if (d.dateKey < today) {
      out.planned += 1;
      out.missed += 1;
    }
  }
  return { ...out, pct: out.planned ? Math.round((out.completed / out.planned) * 100) : null };
}

const PAIRS = [
  ['chest', 'back'],
  ['quads', 'hamstrings'],
  ['biceps', 'triceps'],
];

function muscleSection(log, today) {
  const items = [];
  const week = tally(log, addDays(today, -6), today);
  const before = tally(log, addDays(today, -13), addDays(today, -7));
  for (const pair of PAIRS) {
    const [hi, lo] = pair.map((m) => ({ m, n: muscleOf(week, m).direct })).sort((a, b) => b.n - a.n);
    if (hi.n < 3 || hi.n - lo.n < 3) continue;
    items.push(
      say('measured', 'neutral', `${MUSCLE_LABEL[hi.m]} got more direct work than ${MUSCLE_LABEL[lo.m].toLowerCase()}`, `${num(hi.n)} direct sets against ${num(lo.n)} in the last 7 days.`)
    );
  }
  const helped = CORE_MUSCLES.map((m) => ({ m, row: muscleOf(week, m) }))
    .filter((x) => x.row.indirect >= 3)
    .sort((a, b) => b.row.indirect - a.row.indirect)
    .slice(0, 2);
  for (const { m, row } of helped) {
    const from = row.moves.filter((x) => x.kind === 'indirect').map((x) => x.name);
    items.push(
      say('estimate', 'neutral', `${MUSCLE_LABEL[m]} also worked indirectly`, `About ${num(row.indirect)} indirect sets in the last 7 days from ${list([...new Set(from)])}, on top of ${num(row.direct)} direct.`)
    );
  }
  const shifts = CORE_MUSCLES.map((m) => ({ m, now: muscleOf(week, m).days, was: muscleOf(before, m).days })).filter((x) => x.was > 0 && x.now > 0 && x.now !== x.was);
  for (const x of shifts.sort((a, b) => Math.abs(b.now - b.was) - Math.abs(a.now - a.was)).slice(0, 2)) {
    items.push(say('measured', 'neutral', `${MUSCLE_LABEL[x.m]} frequency ${x.now > x.was ? 'went up' : 'went down'}`, `Trained directly on ${plural(x.now, 'day')} in the last 7, compared with ${x.was} in the 7 before.`));
  }
  const a = attention(log, today);
  if (!a.ready) return { items, needs: 'Balance between muscles needs at least 4 training days spread over 2 weeks.' };
  const untouched = a.less.filter((r) => r.directPerWeek === 0).map((r) => MUSCLE_LABEL[r.muscle]);
  if (untouched.length) items.push(say('measured', 'attention', 'No direct sets in the last 4 weeks', `${list(untouched, 6)}. That is fine if you planned it that way.`));
  const low = a.less.filter((r) => r.directPerWeek > 0);
  if (low.length) {
    const text = low.map((r) => `${MUSCLE_LABEL[r.muscle]} ${round(r.perWeek, 1)}`).join(', ');
    items.push(say('estimate', 'attention', 'Relatively little work', `Sets per week over the last 4 weeks, indirect included: ${text}. The middle of your own muscle groups is ${round(a.middle, 1)}.`));
  }
  if (a.more.length) {
    const text = a.more.slice(0, 3).map((r) => `${MUSCLE_LABEL[r.muscle]} ${round(r.perWeek, 1)}`).join(', ');
    items.push(say('estimate', 'neutral', 'Relatively more work', `Sets per week over the last 4 weeks, indirect included: ${text}. The middle of your own muscle groups is ${round(a.middle, 1)}.`));
  }
  return { items };
}

function consistencySection({ days, sessions, today }) {
  const items = [];
  const month = startOfMonth(today);
  const now = countPlan(days, month, today, today);
  const last = countPlan(days, addMonths(today, -1), addDays(month, -1), today);
  const of = (c) => `${c.completed} of ${plural(c.planned, 'planned session')} (${c.pct}%)`;
  let needs;
  if (now.planned && last.planned) {
    const d = now.pct - last.pct;
    items.push(
      say('measured', d >= 5 ? 'positive' : 'neutral', d >= 5 ? 'More consistent than last month' : d <= -5 ? 'Below last month so far' : 'About the same as last month', `This month so far: ${of(now)}. Last month: ${of(last)}.`)
    );
  } else if (now.planned) {
    items.push(say('measured', now.pct >= 80 ? 'positive' : 'neutral', 'This month so far', `${of(now)}.`));
    needs = 'A comparison with last month appears once you have a full month of planned training days.';
  } else needs = 'Planned against completed sessions appears after your first planned training day.';
  const four = countPlan(days, addDays(today, -27), today, today);
  if (four.missed) items.push(say('measured', 'neutral', 'Planned days without a session', `${plural(four.missed, 'day')} in the last 4 weeks. Reschedule a day from the Calendar if your week changes.`));
  if (four.extra) items.push(say('measured', 'positive', 'Extra sessions', `${plural(four.extra, 'session')} on days that were not planned, in the last 4 weeks.`));
  const first = sessions[0]?.dateKey;
  if (first && diffDays(first, today) >= 55) {
    const n = (from, to) => sessions.filter((s) => s.dateKey >= from && s.dateKey <= to).length;
    const recent = n(addDays(today, -27), today) / 4;
    const prior = n(addDays(today, -55), addDays(today, -28)) / 4;
    items.push(say('measured', recent > prior ? 'positive' : 'neutral', 'Training frequency', `${round(recent, 1)} sessions per week over the last 4 weeks, ${round(prior, 1)} over the 4 before.`));
  }
  return { items, needs };
}

function exerciseSection(trends, overload, units) {
  const fmt = (p) => (p.topWeight > 0 ? `${round(kgToDisplay(p.topWeight, units), 1)} ${units} × ${p.topReps}` : `${p.topReps} reps`);
  const row = (t) => ({ id: t.id, name: t.name, status: t.status, sessions: t.sessions, since: t.first.dateKey, from: fmt(t.first), to: fmt(t.last), heavier: !!t.heavier });
  const by = (status) => trends.filter((t) => t.status === status);
  const groups = {
    improving: by('improving').sort((a, b) => b.change - a.change).map(row),
    steady: by('steady').sort((a, b) => b.sessions - a.sessions).map(row),
    declining: by('declining').sort((a, b) => a.change - b.change).map(row),
  };
  const waiting = by('new').length;
  const items = [];
  const seen = new Set();
  for (const it of (overload?.groups || []).flatMap((g) => g.items)) {
    const id = String(it.exercise._id);
    if (seen.has(id) || it.decision || it.analysis.status !== 'ready') continue;
    seen.add(id);
    const w = (kg) => (kg > 0 ? `${round(kgToDisplay(kg, units), 1)} ${units}` : 'bodyweight');
    items.push(
      say('recommendation', 'positive', `${it.exercise.name} may be ready for more weight`, `Every working set reached ${it.analysis.repMax} or more reps at ${w(it.analysis.currentWeight)}. The next step is ${w(it.analysis.suggestedWeight)}, if you agree.`)
    );
  }
  const flat = groups.steady.filter((t) => t.sessions >= 4 && !t.heavier);
  for (const t of flat.slice(0, 3)) {
    items.push(say('recommendation', 'neutral', `${t.name} has stayed about the same`, `${t.from === t.to ? t.to : `${t.from} to ${t.to}`} over the last ${t.sessions} sessions. You could aim for one more rep on the first set, or review the rep range.`));
  }
  const needs = groups.improving.length + groups.steady.length + groups.declining.length ? undefined : `Exercise trends need the same exercise in at least ${MIN_SESSIONS} sessions.`;
  return { items: items.slice(0, 5), groups, waiting, needs };
}

function strengthSection({ rows, trends, prs, today }) {
  const items = [];
  if (rows.length) {
    const up = rows.filter((r) => r.pct >= 1);
    items.push(say('estimate', up.length ? 'positive' : 'neutral', 'Estimated 1RM', `Higher than at the start of the last 3 months on ${up.length} of ${plural(rows.length, 'lift')} with enough data.`));
  }
  const best = trends.filter((t) => t.status === 'improving').sort((a, b) => b.change - a.change)[0];
  if (best) items.push(say('measured', 'positive', `${best.name} is moving up`, `Your performance has improved over the last ${best.sessions} sessions, since ${fmtDate(best.first.dateKey)}.`));
  const recent = prs.filter((p) => p.dateKey > addDays(today, -30));
  const prior = prs.filter((p) => p.dateKey <= addDays(today, -30) && p.dateKey > addDays(today, -60));
  if (recent.length) {
    const names = list([...new Set(recent.map((p) => p.exerciseName))]);
    items.push(say('measured', 'positive', plural(recent.length, 'new record'), `In the last 30 days: ${names}.${prior.length ? ` The 30 days before had ${prior.length}.` : ''}`));
  }
  return { items, rows, needs: rows.length ? undefined : 'Strength trends need the same lift in at least 2 sessions, with a set of 12 reps or fewer.' };
}

function loadSection({ sessions, log, trends, checkIns, today }) {
  const items = [];
  const falling = trends.filter((t) => t.status === 'declining' || t.fellTwice);
  if (falling.length >= 2) {
    items.push(say('measured', 'attention', `${falling.length} exercises are below their earlier level`, `${list(falling.map((t) => t.name), 4)}. Several at once can point to tiredness, but also to busy weeks or a changed exercise order.`));
  } else if (falling.length) {
    items.push(say('measured', 'neutral', `${falling[0].name} is below its earlier level`, `Over the last ${falling[0].sessions} sessions. One exercise on its own is often just a hard day.`));
  }
  const sets = (from, to) => summarize(sessions.filter((s) => s.dateKey >= from && s.dateKey <= to)).workingSets;
  const first = sessions[0]?.dateKey;
  const enough = first && diffDays(first, today) >= 34;
  if (enough) {
    const now = sets(addDays(today, -6), today);
    const usual = sets(addDays(today, -34), addDays(today, -7)) / 4;
    if (usual >= 10 && now >= usual * 1.3) {
      items.push(say('measured', 'attention', 'More volume than usual', `${now} working sets in the last 7 days. Your average over the 4 weeks before was ${Math.round(usual)}.`));
    } else if (usual >= 10) {
      items.push(say('measured', 'neutral', 'Weekly volume', `${now} working sets in the last 7 days. Your average over the 4 weeks before was ${Math.round(usual)}.`));
    }
  }
  const week = tally(log, addDays(today, -6), today);
  const often = CORE_MUSCLES.filter((m) => muscleOf(week, m).days >= 4);
  if (often.length) items.push(say('measured', 'attention', 'Same muscles on many days', `${list(often.map((m) => `${MUSCLE_LABEL[m]} on ${muscleOf(week, m).days} days`), 4)}, out of the last 7.`));
  const fortnight = tally(log, addDays(today, -13), today);
  const backToBack = CORE_MUSCLES.map((m) => {
    const on = muscleOf(fortnight, m).byDay;
    return { m, n: rangeKeys(addDays(today, -13), today).filter((d) => on[d] && on[addDays(d, 1)]).length };
  }).filter((x) => x.n >= 2 && !often.includes(x.m));
  if (backToBack.length) {
    const text = backToBack.slice(0, 3).map((x) => `${MUSCLE_LABEL[x.m]} ${x.n} times`).join(', ');
    items.push(say('measured', 'neutral', 'Trained on back-to-back days', `${text}, in the last 14 days. That leaves less rest between those sessions.`));
  }
  // Longest run of training days that is still going (or ended yesterday).
  const trained = new Set(sessions.map((s) => s.dateKey));
  let run = 0;
  for (let d = trained.has(today) ? today : addDays(today, -1); trained.has(d); d = addDays(d, -1)) run += 1;
  if (run >= 6) items.push(say('recommendation', 'attention', `${run} training days in a row`, 'No rest day between them. Consider planning one if you have not.'));
  return { items: [...items, ...checkIns], needs: enough ? undefined : 'Comparing this week with your usual volume needs about 5 weeks of workouts.' };
}

function weekSummary({ sessions, days, today }) {
  const from = startOfWeek(today);
  const between = (a, b) => summarize(sessions.filter((s) => s.dateKey >= a && s.dateKey <= b));
  const pick = ({ sessions: n, workingSets, reps, volumeKg, durationSec, prs }) => ({ sessions: n, workingSets, reps, volumeKg, durationSec, prs });
  const before = pick(between(addDays(from, -7), addDays(today, -7)));
  return { from, plan: countPlan(days, from, today, today), now: pick(between(from, today)), before: before.sessions ? before : null };
}

/**
 * @param sessions  sorted oldest → newest, about the last three months
 * @param days      planned/done calendar days from planVsDone
 * @param prs       record events from the same period
 * @param checkIns  observations from recovery check-ins, already worded
 */
export function buildReport({ sessions, days, prs = [], overload, factors, checkIns = [], units = 'kg', today }) {
  const log = muscleDays(sessions, factors);
  const histories = exerciseHistories(sessions);
  const trends = histories.map(classify);
  return {
    today,
    sessions: sessions.length,
    from: sessions[0]?.dateKey || null,
    week: weekSummary({ sessions, days, today }),
    strength: strengthSection({ rows: strengthRows(histories), trends, prs, today }),
    muscles: muscleSection(log, today),
    exercises: exerciseSection(trends, overload, units),
    consistency: consistencySection({ days, sessions, today }),
    load: loadSection({ sessions, log, trends, checkIns, today }),
  };
}
