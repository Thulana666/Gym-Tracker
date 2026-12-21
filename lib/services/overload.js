import { getActiveProgram } from '@/lib/seed';
import { loadProfile } from '@/lib/services/account';
import { exerciseMap, selectedIds } from '@/lib/services/program';
import { exercisePrefill } from '@/lib/services/prefill';
import { analyzeProgression, incrementFor } from '@/lib/calc/overload';

/** Double-progression status for every selected exercise in the active programme. */
export async function programOverload(userId, today) {
  const [program, profile] = await Promise.all([getActiveProgram(userId), loadProfile(userId, today)]);
  const ids = [...new Set(program.templates.flatMap((t) => selectedIds(t)))];
  const [exMap, prefill] = await Promise.all([exerciseMap(userId, ids), exercisePrefill(userId, ids)]);
  const required = profile.prefs?.progressionSessions || 1;
  const targets = {};
  const groups = program.templates.map((t) => {
    const items = [];
    for (const b of t.blocks) {
      for (const s of b.slots) {
        const id = String(s.options?.[s.selected || 0] || s.options?.[0] || '');
        const ex = exMap.get(id);
        if (!ex || ex.loadType === 'duration') continue;
        const p = prefill[id];
        const opts = { repMin: b.repMin, repMax: b.repMax, increment: incrementFor(ex), targetSets: b.sets, requiredSessions: required };
        targets[id] ||= opts;
        const analysis = analyzeProgression(p?.history || [], opts);
        const decision = p?.decisions?.find((d) => d.basedOnSessionId === analysis.basedOnSessionId) || null;
        items.push({ exercise: ex, block: { section: b.section, sets: b.sets, repMin: b.repMin, repMax: b.repMax }, analysis, decision, bests: p?.bests });
      }
    }
    return { templateId: String(t._id), name: t.name, items };
  });
  return { groups, targets };
}
