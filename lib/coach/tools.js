// What the coach can look up. Each tool returns { data } for the AI and { source } for the athlete:
// a short, checkable summary of what was read. All of them only read; suggest_change prepares a
// change that the athlete has to approve in the app. Tools marked `personal` do not exist for an AI
// service that may only get training records (coachRules in provider.js).
import { z } from 'zod';
import { plannedTemplateId, findTemplate, gymClosed, scheduleModes, modeAt, modeName, estimateMinutes } from '@/lib/schedule';
import { exerciseMap, selectedIds } from '@/lib/services/program';
import { planVsDone } from '@/lib/services/plan';
import { exercisePrefill } from '@/lib/services/prefill';
import { statToBests } from '@/lib/services/workouts';
import { analyzeProgression, incrementFor, PROGRESSION_LABEL } from '@/lib/calc/overload';
import { attention, CORE_MUSCLES, muscleDays, muscleOf, tally } from '@/lib/calc/muscles';
import { classify, exerciseHistories } from '@/lib/calc/trends';
import { dailyWithRolling, strengthSeries } from '@/lib/calc/analytics';
import { readiness, recoveryObservations, isCheckIn } from '@/lib/calc/recovery';
import { totals } from '@/lib/calc/nutrition';
import { PR_LABEL } from '@/lib/calc/prs';
import { addDays, diffDays, fmtDate, rangeKeys, startOfWeek, weekdayOf } from '@/lib/dates';
import { round } from '@/lib/units';
import {
  CARDIO_LABEL,
  COMPOSITION_FIELDS,
  EQUIPMENT_LABEL,
  MEASUREMENT_FIELDS,
  MUSCLE_KEYS,
  MUSCLE_LABEL,
  PHOTO_LABEL,
  TECHNIQUE_LABEL,
  WEEKDAY_LABEL,
  weightHint,
} from '@/lib/constants';
import WorkoutSession from '@/models/WorkoutSession';
import PersonalRecord from '@/models/PersonalRecord';
import BodyMeasurement from '@/models/BodyMeasurement';
import ProgressPhoto from '@/models/ProgressPhoto';
import NutritionLog from '@/models/NutritionLog';
import RecoveryLog from '@/models/RecoveryLog';
import CardioSession from '@/models/CardioSession';
import { groupRecords } from './cards';
import { changes, exercisePairs, findExercise, isDay, periodFacts, setsText, workoutFacts } from './shape';
import { suggestChange, suggestSchema } from './suggest';

const day = z.string().refine(isDay, 'Use a real date as YYYY-MM-DD.');
const muscle = z.enum(MUSCLE_KEYS.filter((m) => m !== 'cardio')).describe('Muscle group key');
const YEAR = 370;

class ToolInput extends Error {}
const checkRange = (from, to) => {
  if (from > to) throw new ToolInput('"from" is after "to".');
  if (diffDays(from, to) > YEAR) throw new ToolInput('Ask for at most one year at a time.');
};
const span = (from, to) => (from === to ? fmtDate(from) : `${fmtDate(from)} – ${fmtDate(to)}`);
const row = (label, value) => ({ label, value: String(value) });
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

const TOOLS = {
  get_training_overview: {
    description:
      'The app’s own analysis of the last three months: this week against last week, estimated 1RM trends, which exercises improve, hold or decline, muscle balance, consistency and training load. Start here for broad questions such as "how is my progress", "what am I neglecting" or "summarise my week".',
    schema: z.object({}),
    doing: () => 'Reading your last three months',
    async run(_, r) {
      const report = await r.report();
      const section = (key) => report[key].items.map((i) => ({ kind: i.kind, finding: `${i.title}. ${i.text}` }));
      const g = report.exercises.groups;
      const trend = (list) => list.slice(0, 15).map((t) => ({ exercise: t.name, from: t.from, to: t.to, sessions: t.sessions, since: t.since }));
      const wk = report.week;
      const totalsOf = (x) => x && { workouts: x.sessions, working_sets: x.workingSets, reps: x.reps, volume: Math.round(r.w(x.volumeKg)), minutes: Math.round(x.durationSec / 60), records: x.prs };
      return {
        data: {
          units: r.units,
          workouts_in_period: report.sessions,
          first_workout_in_period: report.from,
          this_week: { from: wk.from, so_far: totalsOf(wk.now), same_days_last_week: totalsOf(wk.before), planned: wk.plan },
          estimated_1rm: report.strength.rows.map((x) => ({ exercise: x.name, first: `${r.w(x.from.value)} on ${x.from.dateKey}`, latest: `${r.w(x.to.value)} on ${x.to.dateKey}`, change_pct: x.pct, sessions: x.points.length })),
          exercises_counted: { improving: g.improving.length, holding: g.steady.length, declining: g.declining.length },
          improving: trend(g.improving),
          holding: trend(g.steady),
          declining: trend(g.declining),
          too_few_sessions: report.exercises.waiting,
          strength: section('strength'),
          muscle_balance: section('muscles'),
          exercises: section('exercises'),
          consistency: section('consistency'),
          [r.trainingOnly ? 'training_load' : 'load_and_recovery']: section('load'),
          not_enough_data_yet: ['strength', 'muscles', 'exercises', 'consistency', 'load'].map((k) => report[k].needs).filter(Boolean),
        },
        source: {
          title: 'Training over the last three months',
          href: '/progress?tab=insights',
          rows: [
            row('Workouts', report.sessions),
            row('This week', `${plural(wk.now.sessions, 'workout')}, ${plural(wk.now.workingSets, 'working set')}`),
            row('Improving', g.improving.length),
            row('Holding steady', g.steady.length),
            row('Below earlier level', g.declining.length),
          ],
        },
      };
    },
  },

  compare_training: {
    description:
      'Totals, sets per muscle, exercises and planned versus done sessions for one period, next to an earlier period. Use for weekly and monthly summaries and for "compare my chest this month". Leave out the earlier dates to compare with the equally long stretch just before. For a month in progress, pass the same day range of the month before.',
    schema: z.object({
      from: day.describe('First day of the period'),
      to: day.describe('Last day of the period'),
      compare_from: day.optional(),
      compare_to: day.optional(),
      muscle: muscle.optional().describe('Only this muscle group and the exercises that train it directly'),
    }),
    doing: (i) => `Comparing ${i.muscle ? `your ${MUSCLE_LABEL[i.muscle]?.toLowerCase()} training` : 'your training'}`,
    async run(i, r) {
      checkRange(i.from, i.to);
      if (i.from > r.today) throw new ToolInput('That period is in the future.');
      const to = i.to > r.today ? r.today : i.to;
      const n = diffDays(i.from, to);
      const cTo = i.compare_to || (i.compare_from ? addDays(i.compare_from, n) : addDays(i.from, -1));
      const cFrom = i.compare_from || addDays(cTo, -n);
      checkRange(cFrom, cTo);
      const factors = await r.factors();
      const facts = async (from, end) => {
        const sessions = await r.sessions(from, end);
        return periodFacts({ sessions, from, to: end, plan: await planVsDone(r.userId, from, end, r.today, sessions), factors, muscle: i.muscle, w: r.w });
      };
      const [now, before] = await Promise.all([facts(i.from, to), facts(cFrom, cTo)]);
      const label = i.muscle ? `${MUSCLE_LABEL[i.muscle]}: ` : '';
      const brief = (p) => {
        const m = i.muscle && p.muscles[0];
        return m ? `${plural(m.direct_sets, 'direct set')} on ${plural(m.days_trained_directly, 'day')}` : `${plural(p.workouts, 'workout')}, ${plural(p.working_sets, 'set')}`;
      };
      const strip = ({ exercises, ...p }) => p;
      return {
        data: {
          units: r.units,
          ...(i.muscle ? { note: 'Totals such as workouts, sets, reps and volume cover whole workouts. "muscles" and "exercises" cover only the chosen muscle.' } : {}),
          period: { ...strip(now), includes_today: to === r.today },
          earlier: strip(before),
          difference: before.workouts ? changes(before, now) : 'No workouts in the earlier period, so there is nothing to compare with.',
          exercises: exercisePairs(before.exercises, now.exercises),
        },
        source: {
          title: `${label}${span(i.from, to)} against ${span(cFrom, cTo)}`,
          href: i.muscle ? '/progress?tab=muscles' : '/progress',
          rows: [
            row(span(i.from, to), brief(now)),
            row(span(cFrom, cTo), brief(before)),
            ...now.exercises.slice(0, 5).map((x) => row(x.exercise, `best ${x.best_set}${x.best_set.startsWith('BW') ? '' : ` ${r.units}`}, ${plural(x.sets, 'set')}`)),
          ],
        },
      };
    },
  },

  list_workouts: {
    description: 'Logged workouts, newest first, with every working set. Use to look at specific sessions, skipped exercises or the athlete’s own notes.',
    trainingDescription: 'Logged workouts, newest first, with every working set. Use to look at specific sessions or skipped exercises.',
    schema: z.object({
      from: day.optional(),
      to: day.optional(),
      muscle: muscle.optional(),
      limit: z.number().int().min(1).max(20).optional().describe('Default 6'),
    }),
    doing: () => 'Reading your workouts',
    async run(i, r) {
      const to = i.to || r.today;
      const from = i.from || addDays(to, -90);
      checkRange(from, to);
      const all = (await r.sessions(from, to)).slice().reverse();
      const matching = i.muscle ? all.filter((s) => (s.entries || []).some((e) => !e.skipped && (e.exercises || []).some((x) => x.primary === i.muscle))) : all;
      const shown = matching.slice(0, i.limit || 6);
      return {
        data: { units: r.units, from, to, workouts_found: matching.length, workouts: shown.map((s) => workoutFacts(s, r.w, i.muscle)) },
        source: {
          title: `Workouts, ${span(from, to)}`,
          href: '/history',
          rows: shown.slice(0, 8).map((s) => row(`${fmtDate(s.dateKey)} · ${s.templateName || 'Workout'}`, `${plural(s.totals?.workingSets || 0, 'set')}, ${Math.round((s.durationSec || 0) / 60)} min`)),
        },
      };
    },
  },

  get_exercise_history: {
    description:
      'One exercise in detail: every recent session’s sets, estimated 1RM, records, the trend, how weights are logged, and the app’s progression result with the next weight. Use for "why is my bench stuck", "how strong is my squat now" and "what weight next".',
    schema: z.object({
      exercise: z.string().min(2).max(100).describe('Name as the athlete says it, for example "bench press"'),
      sessions: z.number().int().min(1).max(30).optional().describe('How many recent sessions, default 10'),
    }),
    doing: (i) => `Reading your ${i.exercise} history`,
    async run(i, r) {
      const [library, stats] = await Promise.all([r.library(), r.stats()]);
      const { match, others, similar } = findExercise(i.exercise, library, stats);
      if (!match) {
        return {
          data: { found: false, message: `No exercise matching "${i.exercise}" is in the athlete’s library.`, similar },
          source: { title: `Looked for “${i.exercise}”`, href: '/exercises', rows: similar.map((s) => row(s.name, plural(s.sessions, 'session'))) },
        };
      }
      const id = String(match._id);
      const noVolume = r.trainingOnly && match.loadType !== 'weighted'; // it would show body weight
      const [docs, prs, prefill, { targets }] = await Promise.all([
        WorkoutSession.find({ user: r.userId, 'entries.exercises.exerciseId': match._id }).sort({ dateKey: 1, startedAt: 1 }).select('dateKey bodyweightKg entries').lean(),
        PersonalRecord.find({ user: r.userId, exerciseId: match._id, ...(noVolume ? { type: { $ne: 'volume' } } : {}) }).sort({ dateKey: -1 }).limit(8).lean(),
        exercisePrefill(r.userId, [id]),
        r.overload(),
      ]);
      const points = strengthSeries(r.clean(docs), id);
      const recent = points.slice(-(i.sessions || 10));
      const history = exerciseHistories(docs).find((h) => h.id === id);
      const trend = history ? classify(history) : null;
      const opts = targets[id] || { repMin: match.repMin, repMax: match.repMax, increment: incrementFor(match) };
      const a = analyzeProgression(prefill[id]?.history || [], opts);
      const best = statToBests(stats.find((s) => String(s.exerciseId) === id));
      const accepted = prefill[id]?.decisions.find((d) => d.basedOnSessionId === a.basedOnSessionId);
      const lifts = points.filter((p) => p.e1rm);
      return {
        data: {
          found: true,
          exercise: match.name,
          other_matches: others,
          units: r.units,
          weight_means: weightHint(match) || undefined,
          muscle: MUSCLE_LABEL[match.primary],
          equipment: EQUIPMENT_LABEL[match.equipment],
          in_current_plan: !!targets[id],
          total_sessions: points.length,
          sessions: recent.map((p) => ({ date: p.dateKey, sets: setsText(p.topSets, match.loadType, r.w), ...(p.e1rm ? { estimated_1rm: r.w(p.e1rm) } : {}), ...(noVolume ? {} : { volume: Math.round(r.w(p.volume)) }) })),
          trend: trend && { result: trend.status === 'new' ? 'too few sessions for a trend (needs 3)' : trend.status, based_on_last_sessions: trend.sessions },
          estimated_1rm_first_to_latest: lifts.length > 1 ? { first: `${r.w(lifts[0].e1rm)} on ${lifts[0].dateKey}`, latest: `${r.w(lifts.at(-1).e1rm)} on ${lifts.at(-1).dateKey}` } : undefined,
          best: best.hasHistory ? { heaviest_set: setsText([{ weightKg: best.maxWeight, reps: best.maxWeightReps }], match.loadType, r.w), best_estimated_1rm: best.maxE1rm ? r.w(best.maxE1rm) : undefined } : undefined,
          records: prs.map((p) => ({ date: p.dateKey, type: PR_LABEL[p.type], value: p.type === 'reps' ? `${p.reps} reps at ${r.w(p.weightKg)}` : r.w(p.value) })),
          next_time: match.loadType === 'duration' ? undefined : progressFacts(a, opts, accepted, r),
          athlete_note: match.notes ? match.notes.slice(0, 300) : undefined,
        },
        source: {
          title: match.name,
          href: `/exercises/${id}`,
          rows: recent
            .slice(-6)
            .reverse()
            .map((p) => row(fmtDate(p.dateKey), `${setsText(p.topSets, match.loadType, r.w)}${match.loadType === 'bodyweight' ? '' : ` ${r.units}`}`)),
        },
      };
    },
  },

  get_plan: {
    description:
      'The schedule from one day onwards: planned session, rest day or gym closed, and what was already logged. The first day comes with its full session: exercises, sets, reps, rest, last performance and the next weight. Use for "what should I train today" and before suggesting a schedule change.',
    schema: z.object({ from: day.optional().describe('Default today'), days: z.number().int().min(1).max(21).optional().describe('Default 7') }),
    doing: () => 'Reading your schedule',
    async run(i, r) {
      const from = i.from || r.today;
      const to = addDays(from, (i.days || 7) - 1);
      const [program, overrides, sessions] = await Promise.all([r.program(), r.overrides(from, to), r.sessions(from, to)]);
      const list = rangeKeys(from, to).map((d) => {
        const t = findTemplate(program, plannedTemplateId(d, program, r.profile, overrides));
        const done = sessions.filter((s) => s.dateKey === d).map((s) => s.templateName || 'Workout');
        const closed = gymClosed(d);
        return {
          date: d,
          weekday: WEEKDAY_LABEL[weekdayOf(d)],
          plan: t ? t.name : closed ? `Gym closed (${closed})` : 'Rest day',
          ...(t && closed ? { warning: `The gym is closed that day (${closed})` } : {}),
          ...(done.length ? { already_logged: done } : {}),
        };
      });
      const first = findTemplate(program, plannedTemplateId(from, program, r.profile, overrides));
      return {
        data: {
          units: r.units,
          schedule: modeName(scheduleModes(program, { archived: true }), modeAt(from, r.profile)),
          days: list,
          session: first ? await sessionFacts(first, r) : `No session is planned on ${from}.`,
        },
        source: { title: `Schedule, ${span(from, to)}`, href: '/program', rows: list.slice(0, 8).map((d) => row(`${d.weekday.slice(0, 3)} ${fmtDate(d.date)}`, d.already_logged ? `${d.plan} (logged)` : d.plan)) },
      };
    },
  },

  get_program: {
    description:
      'The whole training programme: every session with its exercises, sets, reps and rest, the weekly schedule, and planned direct sets per muscle in one week. Use for questions about volume and structure, and before suggesting changes to sets, reps or rest.',
    schema: z.object({}),
    doing: () => 'Reading your programme',
    async run(_, r) {
      const program = await r.program();
      const exMap = await exerciseMap(r.userId, [...new Set(program.templates.flatMap((t) => selectedIds(t)))]);
      const mode = modeAt(r.today, r.profile);
      const week = program.schedules?.[mode] || {};
      const planned = {};
      for (const id of Object.values(week)) {
        for (const b of findTemplate(program, id)?.blocks || []) {
          for (const s of b.slots) {
            const x = exMap.get(String(s.options?.[s.selected || 0]));
            if (x && x.loadType !== 'duration') planned[x.primary] = (planned[x.primary] || 0) + b.sets;
          }
        }
      }
      const perMuscle = Object.entries(planned).sort((a, b) => b[1] - a[1]);
      return {
        data: {
          programme: program.name,
          schedule: modeName(scheduleModes(program, { archived: true }), mode),
          week: Object.fromEntries(Object.entries(WEEKDAY_LABEL).map(([k, label]) => [label, findTemplate(program, week[k])?.name || 'Rest day'])),
          sessions: program.templates.map((t) => ({ name: t.name, estimated_minutes: estimateMinutes(t), exercises: blockFacts(t, exMap) })),
          planned_direct_sets_per_week: Object.fromEntries(perMuscle.map(([m, n]) => [MUSCLE_LABEL[m], n])),
        },
        source: { title: 'Your programme', href: '/program', rows: perMuscle.slice(0, 8).map(([m, n]) => row(MUSCLE_LABEL[m], `${n} planned direct sets a week`)) },
      };
    },
  },

  get_muscle_volume: {
    description:
      'Working sets per muscle group: direct sets (counted) and indirect sets (estimated share from helping muscles), days trained, days since last trained, and which groups get relatively much or little. Use for balance, neglected muscles, frequency and "too much volume".',
    schema: z.object({ weeks: z.number().int().min(1).max(12).optional().describe('How many weeks back from today, default 4') }),
    doing: () => 'Counting your sets per muscle',
    async run(i, r) {
      const asked = i.weeks || 4;
      const from = addDays(r.today, -(asked * 7 - 1));
      const wide = addDays(r.today, -83);
      const [sessions, factors] = await Promise.all([r.sessions(from < wide ? from : wide, r.today), r.factors()]);
      const log = muscleDays(sessions, factors);
      const t = tally(log, from, r.today);
      // Empty weeks before the first workout do not count towards the weekly average.
      const start = log.days[0]?.dateKey;
      const weeks = start && start > from ? Math.max(1, round((diffDays(start, r.today) + 1) / 7, 1)) : asked;
      const last7 = tally(log, addDays(r.today, -6), r.today);
      const a = attention(log, r.today);
      const rows = CORE_MUSCLES.map((m) => {
        const x = muscleOf(t, m);
        const last = log.days.findLast((d) => d.sets.some(([k]) => log.moves[k].primary === m));
        return {
          muscle: MUSCLE_LABEL[m],
          direct_sets_per_week: round(x.direct / weeks, 1),
          indirect_sets_per_week_estimate: round(x.indirect / weeks, 1),
          direct_sets_last_7_days: muscleOf(last7, m).direct,
          days_trained_per_week: round(x.days / weeks, 1),
          days_since_last_direct_work: last ? diffDays(last.dateKey, r.today) : null,
          mostly_from: x.moves.slice(0, 3).map((v) => `${v.name} (${v.sets} sets, ${v.kind})`),
        };
      }).sort((x, y) => y.direct_sets_per_week - x.direct_sets_per_week);
      return {
        data: {
          from,
          to: r.today,
          averaged_over_weeks: weeks,
          workouts: sessions.filter((s) => s.dateKey >= from).length,
          muscles: rows,
          compared_with_own_middle: a.ready
            ? { based_on: 'last 4 weeks, indirect sets included', middle_sets_per_week: round(a.middle, 1), relatively_more: a.more.map((x) => MUSCLE_LABEL[x.muscle]), relatively_less: a.less.map((x) => MUSCLE_LABEL[x.muscle]) }
            : 'Needs at least 4 training days spread over 2 weeks.',
        },
        source: { title: `Sets per muscle, ${span(from, r.today)}`, href: '/progress?tab=muscles', rows: rows.slice(0, 11).map((x) => row(x.muscle, `${x.direct_sets_per_week} direct + ${x.indirect_sets_per_week_estimate} indirect a week`)) },
      };
    },
  },

  get_records: {
    description: 'Personal records with dates, and the best set and estimated 1RM of the most-trained exercises.',
    schema: z.object({ since: day.optional().describe('Only records from this day on'), limit: z.number().int().min(1).max(40).optional().describe('Default 15') }),
    doing: () => 'Reading your personal records',
    async run(i, r) {
      const library = await r.library();
      const filter = { user: r.userId, ...(i.since ? { dateKey: { $gte: i.since } } : {}) };
      // Volume records of bodyweight exercises include body weight.
      if (r.trainingOnly) filter.$or = [{ type: { $ne: 'volume' } }, { exerciseId: { $in: library.filter((e) => e.loadType === 'weighted').map((e) => e._id) } }];
      const [events, count, stats] = await Promise.all([
        PersonalRecord.find(filter).sort({ dateKey: -1, createdAt: -1 }).limit((i.limit || 15) * 4).lean(),
        PersonalRecord.countDocuments(filter),
        r.stats(),
      ]);
      const by = new Map(library.map((e) => [String(e._id), e]));
      const value = (e) => (e.type === 'reps' ? `${e.reps} reps at ${r.kg(e.weightKg)}` : r.kg(e.value));
      const groups = groupRecords(events).slice(0, i.limit || 15);
      return {
        data: {
          units: r.units,
          records_found: count,
          note: 'Newest first, one line per exercise and day. One workout can set several kinds of record.',
          records: groups.map((g) => ({ date: g.dateKey, exercise: g.exerciseName, ...Object.fromEntries(g.events.map((e) => [PR_LABEL[e.type], `${value(e)}${e.previousValue ? ` (before: ${e.type === 'reps' ? `${e.previousValue} reps` : r.kg(e.previousValue)})` : ''}`])) })),
          best_lifts: stats
            .filter((s) => by.has(String(s.exerciseId)))
            .slice(0, 12)
            .map((s) => {
              const x = by.get(String(s.exerciseId));
              return { exercise: x.name, heaviest_set: setsText([{ weightKg: s.maxWeight, reps: s.maxWeightReps }], x.loadType, r.w), best_estimated_1rm: s.maxE1rm ? r.w(s.maxE1rm) : undefined, sessions: s.sessions, last_done: s.lastDateKey };
            }),
        },
        source: { title: i.since ? `Personal records since ${fmtDate(i.since)}` : 'Personal records', href: '/progress?tab=records', rows: groups.slice(0, 8).map((g) => row(`${fmtDate(g.dateKey)} · ${g.exerciseName}`, `${PR_LABEL[g.events[0].type]}: ${value(g.events[0])}`)) },
      };
    },
  },

  get_body_progress: {
    personal: true,
    description:
      'Body weight trend, tape measurements, body composition and target weight, with first and latest values and their dates. Lists which progress photos exist (date and pose), not what they look like.',
    schema: z.object({ months: z.number().int().min(1).max(24).optional().describe('Default 6') }),
    doing: () => 'Reading your body weight and measurements',
    async run(i, r) {
      const from = addDays(r.today, -Math.round((i.months || 6) * 30.4));
      const [items, photos] = await Promise.all([
        BodyMeasurement.find({ user: r.userId, dateKey: { $gte: from, $lte: r.today } }).sort({ dateKey: 1, createdAt: 1 }).lean(),
        ProgressPhoto.find({ user: r.userId }).sort({ dateKey: -1 }).limit(60).select('dateKey category weightKg milestone').lean(),
      ]);
      const weights = dailyWithRolling(items.filter((m) => m.weightKg).map((m) => ({ dateKey: m.dateKey, value: m.weightKg })));
      const first = weights[0];
      const last = weights.at(-1);
      const compare = (fields, conv, unit) =>
        fields
          .map((f) => {
            const have = items.filter((m) => m[f.key] != null);
            if (!have.length) return null;
            const a = have[0];
            const b = have.at(-1);
            const c = f.unit === '%' ? (v) => v : conv;
            return {
              what: f.label,
              unit: f.unit === '%' ? '%' : unit,
              latest: c(b[f.key]),
              latest_date: b.dateKey,
              ...(have.length > 1 && a.dateKey !== b.dateKey ? { first: c(a[f.key]), first_date: a.dateKey, change: round(c(b[f.key]) - c(a[f.key]), 1) } : { note: 'measured once, so no change can be given' }),
            };
          })
          .filter(Boolean);
      const tape = compare(MEASUREMENT_FIELDS, (v) => round(v, 1), 'cm');
      const composition = compare(COMPOSITION_FIELDS, r.w, r.units);
      const target = r.profile.targetWeightKg;
      const poses = {};
      for (const p of photos) (poses[PHOTO_LABEL[p.category] || p.category] ||= []).push(p.dateKey);
      const show = (m) => row(m.what, `${m.latest} ${m.unit}${m.change == null ? '' : ` (${m.change > 0 ? '+' : ''}${m.change} since ${fmtDate(m.first_date)})`}`);
      return {
        data: {
          units: r.units,
          from,
          body_weight: weights.length
            ? {
                entries: weights.length,
                first: { date: first.dateKey, value: r.w(first.value) },
                latest: { date: last.dateKey, value: r.w(last.value), seven_day_average: r.w(last.avg) },
                change: round(r.w(last.value) - r.w(first.value), 1),
                recent: weights.slice(-14).map((p) => ({ date: p.dateKey, value: r.w(p.value) })),
              }
            : 'No body weight logged in this period.',
          start_weight: r.w(r.profile.startWeightKg),
          target_weight: r.w(target),
          to_target: target && last ? round(r.w(target) - r.w(last.value), 1) : undefined,
          measurements: tape.length ? tape : 'No tape measurements in this period.',
          composition: composition.length ? composition : 'No body composition values in this period.',
          photos: photos.length ? { note: 'You cannot see these. Comparing them side by side is done by the athlete under Body Analytics, Photos.', by_pose: Object.fromEntries(Object.entries(poses).map(([k, v]) => [k, v.slice(0, 6)])) } : 'No progress photos.',
        },
        source: {
          title: `Body weight and measurements since ${fmtDate(from)}`,
          href: '/body',
          rows: [...(last ? [row('Body weight', `${r.kg(last.value)} on ${fmtDate(last.dateKey)}`)] : []), ...(target ? [row('Target', r.kg(target))] : []), ...tape.slice(0, 6).map(show), ...(photos.length ? [row('Progress photos', photos.length)] : [])],
        },
      };
    },
  },

  get_nutrition: {
    personal: true,
    description: 'Logged food and water per day, averages over the days that were logged, and the athlete’s own targets.',
    schema: z.object({ days: z.number().int().min(1).max(60).optional().describe('Default 14') }),
    doing: () => 'Reading your nutrition log',
    async run(i, r) {
      const n = i.days || 14;
      const from = addDays(r.today, -(n - 1));
      const logs = await NutritionLog.find({ user: r.userId, dateKey: { $gte: from, $lte: r.today } }).lean();
      const days = rangeKeys(from, r.today)
        .map((d) => logs.filter((l) => l.dateKey === d))
        .filter((ls) => ls.some((l) => l.kind === 'food'))
        .map((ls) => ({ date: ls[0].dateKey, ...totals(ls) }));
      const avg = (k) => Math.round(days.reduce((a, d) => a + (d[k] || 0), 0) / days.length);
      const t = r.profile.nutrition || {};
      const targets = { calories: t.calories || undefined, protein_g: t.proteinG || undefined, carbs_g: t.carbsG || undefined, fat_g: t.fatG || undefined };
      return {
        data: {
          from,
          to: r.today,
          days_with_food_logged: days.length,
          days_without_food_logged: n - days.length,
          note: 'Days without a log are unknown, not zero. Today may be incomplete.',
          average_on_logged_days: days.length ? { calories: avg('kcal'), protein_g: avg('protein'), carbs_g: avg('carbs'), fat_g: avg('fat') } : null,
          targets,
          days: days.slice(-14).map((d) => ({ date: d.date, calories: Math.round(d.kcal), protein_g: Math.round(d.protein), water_ml: d.waterMl })),
        },
        source: {
          title: `Nutrition log, ${span(from, r.today)}`,
          href: '/nutrition',
          rows: [row('Days with food logged', `${days.length} of ${n}`), ...(days.length ? [row('Average calories', `${avg('kcal')} kcal${t.calories ? ` (target ${t.calories})` : ''}`), row('Average protein', `${avg('protein')} g${t.proteinG ? ` (target ${t.proteinG})` : ''}`)] : [])],
        },
      };
    },
  },

  get_recovery: {
    personal: true,
    description: 'Recovery check-ins (sleep, soreness, fatigue, energy, stress), the readiness estimate, rest days, cardio and when each muscle was last trained. Use for tiredness, deloads and "adjust for better recovery".',
    schema: z.object({ days: z.number().int().min(3).max(60).optional().describe('Default 14') }),
    doing: () => 'Reading your recovery check-ins',
    async run(i, r) {
      const n = i.days || 14;
      const from = addDays(r.today, -(n - 1));
      const range = { $gte: from, $lte: r.today };
      const [logs, cardio, sessions] = await Promise.all([
        RecoveryLog.find({ user: r.userId, dateKey: range }).sort({ dateKey: 1 }).lean(),
        CardioSession.find({ user: r.userId, dateKey: range }).sort({ dateKey: 1 }).lean(),
        r.sessions(from < addDays(r.today, -13) ? from : addDays(r.today, -13), r.today),
      ]);
      const trained = new Set(sessions.filter((s) => s.dateKey >= from).map((s) => s.dateKey));
      const log = muscleDays(sessions, {});
      const checkIns = logs.filter(isCheckIn);
      const latest = checkIns.at(-1);
      const ready = readiness(latest);
      const minutes = cardio.reduce((a, c) => a + (c.minutes || 0), 0);
      return {
        data: {
          from,
          to: r.today,
          check_ins: checkIns.map((l) => ({ date: l.dateKey, sleep_hours: l.sleepHours, sleep_quality: l.sleepQuality, soreness: l.soreness, fatigue: l.fatigue, energy: l.energy, stress: l.stress, sore_areas: l.sorenessAreas?.length ? l.sorenessAreas : undefined, note: l.notes ? l.notes.slice(0, 200) : undefined })),
          scales: '1 (low) to 5 (high)',
          readiness_estimate: ready ? { ...ready, from_check_in_on: latest.dateKey } : 'No check-in to estimate from.',
          observations: recoveryObservations({ logs, sessions, today: r.today }).map((o) => o.text),
          training_days: trained.size,
          days_without_training: n - trained.size,
          days_since_each_muscle: Object.fromEntries(
            CORE_MUSCLES.map((m) => [MUSCLE_LABEL[m], log.days.findLast((d) => d.sets.some(([k]) => log.moves[k].primary === m))?.dateKey])
              .filter(([, d]) => d)
              .map(([m, d]) => [m, diffDays(d, r.today)])
          ),
          cardio: { sessions: cardio.length, minutes, list: cardio.slice(-10).map((c) => ({ date: c.dateKey, type: CARDIO_LABEL[c.type] || c.type, minutes: c.minutes, intensity: c.intensity })) },
        },
        source: {
          title: `Recovery and cardio, ${span(from, r.today)}`,
          href: '/recovery',
          rows: [
            row('Check-ins', checkIns.length),
            ...(latest ? [row(`Latest, ${fmtDate(latest.dateKey)}`, [latest.sleepHours != null && `${latest.sleepHours} h sleep`, latest.soreness && `soreness ${latest.soreness}/5`, latest.fatigue && `fatigue ${latest.fatigue}/5`].filter(Boolean).join(', ') || 'saved')] : []),
            row('Training days', `${trained.size} of ${n}`),
            row('Cardio', `${plural(cardio.length, 'session')}, ${minutes} min`),
          ],
        },
      };
    },
  },

  find_exercises: {
    description:
      'Exercises in the athlete’s library, with equipment and how often each was logged. Use to suggest alternatives. The app does not record which gym equipment is available; equipment of exercises they have already logged is the best evidence.',
    schema: z.object({ muscle: muscle.optional(), equipment: z.enum(Object.keys(EQUIPMENT_LABEL)).optional(), name: z.string().max(60).optional() }),
    doing: (i) => (i.muscle ? `Looking through your ${MUSCLE_LABEL[i.muscle]?.toLowerCase()} exercises` : 'Looking through your exercise library'),
    async run(i, r) {
      const [library, stats, { targets }] = await Promise.all([r.library(), r.stats(), r.overload()]);
      const count = new Map(stats.map((s) => [String(s.exerciseId), s.sessions || 0]));
      const text = i.name?.toLowerCase();
      const list = library
        .filter((e) => !e.archived && (!i.muscle || e.primary === i.muscle) && (!i.equipment || e.equipment === i.equipment) && (!text || e.name.toLowerCase().includes(text)))
        .map((e) => ({ exercise: e.name, muscle: MUSCLE_LABEL[e.primary], also_works: (e.secondary || []).map((m) => MUSCLE_LABEL[m]), equipment: EQUIPMENT_LABEL[e.equipment], type: e.category, sessions_logged: count.get(String(e._id)) || 0, in_current_plan: !!targets[String(e._id)] }))
        .sort((a, b) => b.sessions_logged - a.sessions_logged);
      return {
        data: { found: list.length, exercises: list.slice(0, 25) },
        source: { title: 'Your exercise library', href: '/exercises', rows: list.slice(0, 8).map((e) => row(e.exercise, `${e.equipment}, ${plural(e.sessions_logged, 'session')}`)) },
      };
    },
  },

  suggest_change: {
    description:
      'Shows the athlete one change to approve. It changes nothing by itself. Kinds: move_workout (move a planned session from one day to another), rest_day (rest instead of the planned session), change_sets (sets, reps or rest of one exercise in one session), use_weight (accept the app’s next weight for an exercise that is ready for more). Read the plan first.',
    schema: suggestSchema,
    doing: () => 'Preparing a change for you to approve',
    run: suggestChange,
  },
};

/** The next weight, from the app's own progression rule. */
function progressFacts(a, opts, decision, r) {
  if (a.status === 'no-data') return { result: 'No history yet. The first session sets the starting weight.', rep_range: `${opts.repMin}–${opts.repMax}` };
  const up = a.status === 'ready';
  return {
    result: PROGRESSION_LABEL[a.status] || a.status,
    rep_range: `${a.repMin}–${a.repMax}`,
    last_working_weight: r.w(a.currentWeight),
    last_date: a.lastDate,
    ...(up ? { next_weight: r.w(a.suggestedWeight), rule: 'Every working set reached the top of the rep range.', athlete_decision: decision?.status || 'not decided yet' } : { next_weight: `stay at ${r.w(a.currentWeight)}` }),
    ...(a.targets ? { rep_targets_per_set: a.targets } : {}),
  };
}

const blockFacts = (t, exMap) =>
  t.blocks.flatMap((b) =>
    b.slots
      .map((s) => exMap.get(String(s.options?.[s.selected || 0] ?? s.options?.[0])))
      .filter(Boolean)
      .map((x) => ({
        exercise: x.name,
        muscle: MUSCLE_LABEL[x.primary],
        sets: b.sets,
        reps: `${b.repMin}–${b.repMax}`,
        rest_seconds: b.restSec,
        ...(b.kind === 'superset' ? { superset: b.section || true } : {}),
        ...(b.technique && b.technique !== 'none' ? { technique: TECHNIQUE_LABEL[b.technique] } : {}),
      }))
  );

/** A planned session with last performance and next weight per exercise. */
async function sessionFacts(t, r) {
  const [exMap, { groups }] = await Promise.all([exerciseMap(r.userId, selectedIds(t)), r.overload()]);
  const items = groups.find((g) => g.templateId === String(t._id))?.items || [];
  return {
    name: t.name,
    estimated_minutes: estimateMinutes(t),
    ...(t.cardio?.required ? { cardio: `${t.cardio.minMinutes}–${t.cardio.maxMinutes} min ${CARDIO_LABEL[t.cardio.defaultType] || ''}`.trim() } : {}),
    exercises: blockFacts(t, exMap).map((b) => {
      const it = items.find((x) => x.exercise.name === b.exercise);
      if (!it) return b;
      const a = it.analysis;
      return {
        ...b,
        weight_means: weightHint(it.exercise) || undefined,
        last_time: a.lastSets ? `${setsText(a.lastSets, it.exercise.loadType, r.w)} on ${a.lastDate}` : 'never logged',
        next_time: progressFacts(a, it.block, it.decision, r),
      };
    }),
  };
}

const cap = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const tidy = (name, s) => s && { tool: name, title: cap(s.title, 140), href: s.href, rows: s.rows.slice(0, 11).map((x) => ({ label: cap(x.label, 120), value: cap(x.value, 200) })) };

const listed = (trainingOnly) =>
  Object.entries(TOOLS)
    .filter(([, t]) => !(trainingOnly && t.personal))
    .map(([name, t]) => {
      const { $schema, ...input_schema } = z.toJSONSchema(t.schema);
      return { name, description: (trainingOnly && t.trainingDescription) || t.description, input_schema };
    });
const LISTS = { all: listed(false), training: listed(true) };

export const toolList = ({ trainingOnly }) => (trainingOnly ? LISTS.training : LISTS.all);

/** True when an answer was written from records that a training-only service must not get. */
export const usedPersonal = (message) => (message.sources || []).some((s) => TOOLS[s.tool]?.personal);

/** What the app shows while a tool runs. The input may still be incomplete or invalid here. */
export function doing(name, input) {
  const t = TOOLS[name];
  const parsed = t?.schema.safeParse(input);
  return t ? cap(t.doing(parsed.success ? parsed.data : { exercise: 'exercise' }), 80) : 'Reading your records';
}

/** Runs one tool. Bad input comes back as an explanation the AI can correct, never as a crash. */
export async function runTool(name, input, records) {
  const t = TOOLS[name];
  if (!t || (records.trainingOnly && t.personal)) return { error: `There is no tool called ${name}.` };
  const parsed = t.schema.safeParse(input ?? {});
  if (!parsed.success) return { error: parsed.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ') };
  try {
    const { data, source, proposal } = await t.run(parsed.data, records);
    return { data, source: tidy(name, source), proposal };
  } catch (err) {
    if (err instanceof ToolInput || err?.name === 'SuggestError') return { error: err.message };
    console.error('[coach] tool', name, err);
    return { error: 'These records could not be read just now. Tell the athlete, and do not guess.' };
  }
}
