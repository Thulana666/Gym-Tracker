// Shapes the programme for PUT /api/program and keeps editor-only keys out of the request.
export function programBody(program) {
  return {
    name: program.name,
    templates: program.templates.map((t) => ({
      ...(t._id ? { _id: String(t._id) } : {}),
      ...(t.key ? { key: t.key } : {}),
      name: t.name,
      focus: t.focus || [],
      cardio: {
        required: !!t.cardio?.required,
        minMinutes: Number(t.cardio?.minMinutes) || 0,
        maxMinutes: Number(t.cardio?.maxMinutes) || 0,
        defaultType: t.cardio?.defaultType || 'treadmill',
      },
      notes: t.notes || '',
      blocks: (t.blocks || []).map((b) => ({
        ...(b._id ? { _id: String(b._id) } : {}),
        section: b.section || '',
        kind: b.slots.length > 1 ? 'superset' : 'straight',
        slots: b.slots.map((s) => ({ options: s.options.map(String), selected: s.selected || 0 })),
        sets: Number(b.sets),
        repMin: Number(b.repMin),
        repMax: Number(b.repMax),
        restSec: Number(b.restSec),
        technique: b.technique || 'none',
        notes: b.notes || '',
      })),
    })),
    schedules: {
      university: weekOf(program.schedules?.university),
      vacation: weekOf(program.schedules?.vacation),
    },
  };
}

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
function weekOf(w = {}) {
  return Object.fromEntries(DAYS.map((d) => [d, w?.[d] ? String(w[d]) : null]));
}

/** Rep range and rest defaults for a newly added exercise. */
export function blockDefaults(ex, restDefaults = {}) {
  const compound = ex.category === 'compound';
  const calves = ex.primary === 'calves';
  return {
    sets: 3,
    repMin: ex.repMin || (calves ? 15 : compound ? 8 : 10),
    repMax: ex.repMax || (calves ? 25 : compound ? 12 : 15),
    restSec: compound ? restDefaults.compound || 120 : restDefaults.isolation || 75,
  };
}
