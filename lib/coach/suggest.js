// Prepares a change for the athlete to approve. Everything is checked against the real plan here;
// the app applies it through the same requests the Program and Progress pages use, and only after
// the athlete presses Approve.
import { z } from 'zod';
import { plannedTemplateId, findTemplate, gymClosed } from '@/lib/schedule';
import { exerciseMap, selectedIds } from '@/lib/services/program';
import { fmtDate, weekdayOf } from '@/lib/dates';
import { WEEKDAY_LABEL } from '@/lib/constants';
import { findExercise, isDay } from './shape';

const day = z.string().refine(isDay, 'Use a real date as YYYY-MM-DD.');
export const suggestSchema = z.object({
  kind: z.enum(['move_workout', 'rest_day', 'change_sets', 'use_weight']),
  reason: z.string().min(5).max(300).describe('One sentence for the athlete: why this helps, based on their records'),
  date: day.optional().describe('move_workout: the day to move from. rest_day: the day to rest'),
  to_date: day.optional().describe('move_workout: the day to move to'),
  session: z.string().max(80).optional().describe('change_sets: name of the session'),
  exercise: z.string().max(100).optional().describe('change_sets and use_weight: name of the exercise'),
  sets: z.number().int().min(1).max(12).optional(),
  rep_min: z.number().int().min(1).max(100).optional(),
  rep_max: z.number().int().min(1).max(100).optional(),
  rest_seconds: z.number().int().min(0).max(900).optional(),
});

class SuggestError extends Error {
  name = 'SuggestError';
}
const need = (ok, message) => {
  if (!ok) throw new SuggestError(message);
};
const dayName = (d) => `${WEEKDAY_LABEL[weekdayOf(d)]} ${fmtDate(d)}`;

async function planned(r, d) {
  const [program, overrides] = await Promise.all([r.program(), r.overrides(d, d)]);
  return findTemplate(program, plannedTemplateId(d, program, r.profile, overrides));
}

const BUILD = {
  async move_workout(i, r) {
    need(i.date && i.to_date, 'move_workout needs date and to_date.');
    need(i.date !== i.to_date, 'Those are the same day.');
    need(i.date >= r.today && i.to_date >= r.today, 'Only today and future days can be changed.');
    const [from, to] = await Promise.all([planned(r, i.date), planned(r, i.to_date)]);
    need(from, `No session is planned on ${i.date}.`);
    const closed = gymClosed(i.to_date);
    return {
      title: `Move ${from.name} to ${dayName(i.to_date)}`,
      before: `${from.name} on ${dayName(i.date)}`,
      after: `${from.name} on ${dayName(i.to_date)}, rest on ${dayName(i.date)}`,
      note: [to && `This replaces ${to.name}, planned on ${dayName(i.to_date)}.`, closed && `The gym is closed that day (${closed}).`].filter(Boolean).join(' '),
      data: { from: i.date, to: i.to_date },
    };
  },
  async rest_day(i, r) {
    need(i.date, 'rest_day needs date.');
    need(i.date >= r.today, 'Only today and future days can be changed.');
    const t = await planned(r, i.date);
    need(t, `No session is planned on ${i.date}, so it is already a rest day.`);
    return { title: `Rest on ${dayName(i.date)}`, before: `${t.name} planned`, after: 'Rest day', note: `${t.name} is not moved to another day.`, data: { date: i.date } };
  },
  async change_sets(i, r) {
    need(i.session && i.exercise, 'change_sets needs session and exercise.');
    const program = await r.program();
    const name = i.session.trim().toLowerCase();
    const t = program.templates.find((x) => x.name.toLowerCase() === name) || program.templates.find((x) => x.name.toLowerCase().includes(name));
    need(t, `There is no session called "${i.session}". The sessions are: ${program.templates.map((x) => x.name).join(', ')}.`);
    const exMap = await exerciseMap(r.userId, selectedIds(t));
    const { match } = findExercise(i.exercise, [...exMap.values()], []);
    need(match, `${t.name} has no exercise called "${i.exercise}". It has: ${[...exMap.values()].map((e) => e.name).join(', ')}.`);
    const block = t.blocks.find((b) => b.slots.some((s) => String(s.options?.[s.selected || 0] ?? s.options?.[0]) === String(match._id)));
    const old = { sets: block.sets, repMin: block.repMin, repMax: block.repMax, restSec: block.restSec };
    const next = { sets: i.sets ?? old.sets, repMin: i.rep_min ?? old.repMin, repMax: i.rep_max ?? old.repMax, restSec: i.rest_seconds ?? old.restSec };
    need(next.repMin <= next.repMax, 'rep_min must not be above rep_max.');
    need(Object.keys(old).some((k) => old[k] !== next[k]), 'That is what the plan already says.');
    const say = (v) => `${v.sets} × ${v.repMin}–${v.repMax} reps, ${v.restSec} s rest`;
    return {
      title: `${match.name} in ${t.name}`,
      before: say(old),
      after: say(next),
      note: `Applies to every future ${t.name} session.${block.slots.length > 1 ? ' It is a superset, so its partner exercise changes too.' : ''}`,
      data: { templateId: String(t._id), blockId: String(block._id), before: old, after: next },
    };
  },
  async use_weight(i, r) {
    need(i.exercise, 'use_weight needs exercise.');
    const items = (await r.overload()).groups.flatMap((g) => g.items);
    const { match } = findExercise(i.exercise, items.map((x) => x.exercise), []);
    const it = match && items.find((x) => String(x.exercise._id) === String(match._id));
    need(it, `"${i.exercise}" is not in the current plan.`);
    need(it.analysis.status === 'ready', `${it.exercise.name} is not ready for more weight by the app’s progression rule.`);
    need(!it.decision, `The athlete already decided on the next weight for ${it.exercise.name} (${it.decision?.status}).`);
    const a = it.analysis;
    return {
      title: `${it.exercise.name}: ${r.kg(a.suggestedWeight)} next time`,
      before: r.kg(a.currentWeight),
      after: r.kg(a.suggestedWeight),
      note: 'Your next workout suggests this weight. You can still change it while training.',
      data: { exerciseId: String(it.exercise._id), basedOnSessionId: String(a.basedOnSessionId), fromWeightKg: a.currentWeight, toWeightKg: a.suggestedWeight },
    };
  },
};

export async function suggestChange(i, r) {
  const built = await BUILD[i.kind](i, r);
  return {
    data: { shown_to_athlete: true, status: 'waiting for approval', change: built.title, from: built.before, to: built.after, note: built.note || undefined },
    proposal: { kind: i.kind, reason: i.reason, ...built },
  };
}
