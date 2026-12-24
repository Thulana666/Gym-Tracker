// What a shared workout image says. Only figures from the saved session: no name, body weight or notes.
import { fmtDate, fmtDuration } from '../dates.js';
import { fmtNumber, fmtWeight, kgToDisplay } from '../units.js';
import { sessionTotals } from './sets.js';

function bestText({ weightKg, reps }, loadType, units) {
  const amount = loadType === 'duration' ? `${reps} s` : reps;
  if (!(weightKg > 0)) return loadType === 'duration' ? amount : `${reps} ${reps === 1 ? 'rep' : 'reps'}`;
  return `${loadType === 'bodyweight' ? '+' : ''}${fmtWeight(weightKg, units, units === 'lb' ? 1 : 2)} ${units} × ${amount}`;
}

/** One row per exercise with working sets, in the order they were done, with its heaviest set. */
function exerciseRows(session, prs, units) {
  const records = new Set(prs.map((p) => String(p.exerciseId)));
  const rows = new Map();
  for (const entry of session.entries || []) {
    if (entry.skipped) continue;
    for (const set of entry.sets || []) {
      if (set.isWarmup || set.completed === false) continue;
      entry.exercises.forEach((exercise, i) => {
        const top = set.parts?.[i]?.stages?.find((s) => s.reps > 0);
        if (!top) return;
        const id = String(exercise.exerciseId);
        const row = rows.get(id) || { name: exercise.name, loadType: exercise.loadType, sets: 0, top: null, record: records.has(id) };
        const now = { weightKg: Number(top.weightKg) || 0, reps: Number(top.reps) };
        row.sets += 1;
        if (!row.top || now.weightKg > row.top.weightKg || (now.weightKg === row.top.weightKg && now.reps > row.top.reps)) row.top = now;
        rows.set(id, row);
      });
    }
  }
  return [...rows.values()].map(({ top, ...row }) => ({ ...row, best: bestText(top, row.loadType, units) }));
}

/** Null when the session has no completed set and no cardio: there is nothing to show. */
export function shareCard({ session, totals = session.totals || sessionTotals(session), prs, units = 'kg' }) {
  prs = prs || [];
  const all = exerciseRows(session, prs, units);
  // Volume counts body weight for exercises like pull-ups. With nothing else in the workout,
  // volume ÷ reps would give the person's body weight away, so sets are the headline instead.
  const volume = all.some((r) => r.loadType === 'weighted') ? Math.round(kgToDisplay(totals.volumeKg || 0, units)) : 0;
  const sets = totals.workingSets || 0;
  const everySet = all.reduce((n, r) => n + r.sets, 0); // timed holds too, which working sets leave out
  const cardio = Math.round(session.cardio?.minutes || 0);
  if (!everySet && !cardio) return null;
  const rows = all.map(({ loadType, ...row }) => row);

  let headline = { value: fmtNumber(volume), unit: units, label: 'lifted in total' };
  if (!volume) headline = everySet ? { value: String(everySet), unit: everySet === 1 ? 'set' : 'sets', label: 'completed' } : { value: String(cardio), unit: 'min', label: 'of cardio' };

  // The first four that apply and are not already the headline.
  const stats = [
    session.durationSec > 0 && { value: fmtDuration(session.durationSec), label: 'Time' },
    volume > 0 && sets > 0 && { value: fmtNumber(sets), label: sets === 1 ? 'Working set' : 'Working sets' },
    totals.reps > 0 && { value: fmtNumber(totals.reps), label: 'Reps' },
    prs.length > 0 && { value: String(prs.length), label: prs.length === 1 ? 'New record' : 'New records' },
    everySet > 0 && cardio > 0 && { value: `${cardio}m`, label: 'Cardio' },
    rows.length > 0 && { value: String(rows.length), label: rows.length === 1 ? 'Exercise' : 'Exercises' },
  ]
    .filter(Boolean)
    .slice(0, 4);

  return {
    title: session.templateName || 'Workout',
    date: fmtDate(session.dateKey, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
    headline,
    stats,
    rows,
  };
}
