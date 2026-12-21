// Default 666 Fitness programme. Exercises are referenced by library key and resolved to
// the user's own exercise ids when seeded. `slots` = one entry per exercise in the block;
// each slot lists selectable options, the first being the recommended default.

const COMPOUND = [8, 12];
const ISO = [10, 15];
const CALF = [15, 25];

const b = (section, slots, sets, reps, rest, extra = {}) => ({
  section,
  kind: slots.length > 1 ? 'superset' : 'straight',
  slots,
  sets,
  repMin: reps[0],
  repMax: reps[1],
  restSec: rest,
  technique: extra.technique || 'none',
  notes: extra.notes || '',
});

export const TEMPLATES = [
  {
    key: 'legs_shoulders',
    name: 'Legs + Shoulders',
    focus: ['shoulders', 'quads', 'hamstrings', 'glutes', 'calves'],
    cardio: { required: false, minMinutes: 10, maxMinutes: 20, defaultType: 'incline_walk' },
    blocks: [
      b('Shoulders', [['standing-lateral-raise'], ['bent-over-lateral-raise']], 4, ISO, 90, {
        notes: 'Superset: lateral raise straight into bent-over raise, then rest.',
      }),
      b('Shoulders', [['shoulder-press', 'dumbbell-front-raise']], 3, COMPOUND, 120, {
        notes: 'Shoulder press is the recommended default.',
      }),
      b('Shoulders', [['cable-lateral-raise']], 3, ISO, 75),
      b('Shoulders', [['dumbbell-shrug']], 3, ISO, 75),
      b('Legs', [['smith-machine-squat', 'hack-squat']], 3, COMPOUND, 150),
      b('Legs', [['hip-abduction-machine'], ['hip-adduction-machine']], 3, ISO, 90, {
        notes: 'Superset: abductors then adductors.',
      }),
      b('Legs', [['romanian-deadlift']], 3, COMPOUND, 150),
      b('Legs', [['leg-extension']], 3, ISO, 90, { technique: 'dropset_last' }),
      b('Legs', [['leg-curl']], 3, ISO, 90, { technique: 'dropset_last' }),
      b('Legs', [['hip-thrust']], 3, COMPOUND, 120),
      b('Calves', [['seated-calf-raise']], 3, CALF, 60),
      b('Calves', [['standing-calf-raise', 'hack-squat-calf-raise']], 3, CALF, 60),
    ],
  },
  {
    key: 'chest_biceps_forearms',
    name: 'Chest + Biceps + Forearms',
    focus: ['chest', 'biceps', 'forearms'],
    cardio: { required: true, minMinutes: 10, maxMinutes: 20, defaultType: 'incline_walk' },
    blocks: [
      b('Chest', [['incline-bench-press']], 3, COMPOUND, 150),
      b('Chest', [['decline-bench-press']], 3, COMPOUND, 120),
      b('Chest', [['pec-deck-fly']], 3, ISO, 75),
      b('Chest', [['high-to-low-cable-fly']], 3, ISO, 75),
      b('Chest', [['low-to-high-cable-fly']], 3, ISO, 75),
      b('Biceps', [['standing-dumbbell-curl', 'incline-dumbbell-curl', 'cable-bicep-curl']], 3, ISO, 75),
      b('Biceps', [['dumbbell-hammer-curl', 'rope-hammer-curl']], 3, ISO, 75),
      b('Biceps', [['preacher-curl']], 3, ISO, 75),
      b('Biceps', [['ez-bar-curl', 'barbell-curl']], 3, COMPOUND, 90, {
        technique: 'optional_dropset_or_21s',
      }),
      b('Forearms', [['ez-bar-reverse-curl']], 3, ISO, 60),
      b('Forearms', [['barbell-wrist-curl'], ['barbell-reverse-wrist-curl']], 3, ISO, 60, {
        notes: 'Superset: front wrist curl then back wrist curl.',
      }),
      b('Forearms', [['kb-forward-wrist-curl'], ['kb-backward-wrist-curl']], 3, ISO, 60, {
        notes: 'Superset: forward then backward wrist curl.',
      }),
      b('Forearms', [['dumbbell-wrist-twist']], 3, ISO, 60, {
        technique: 'dropset_all',
        notes: 'Dropset. Adjust sets and reps to taste.',
      }),
    ],
  },
  {
    key: 'back_triceps_abs',
    name: 'Back + Triceps + Abs',
    focus: ['back', 'triceps', 'abs'],
    cardio: { required: true, minMinutes: 10, maxMinutes: 20, defaultType: 'incline_walk' },
    blocks: [
      b('Back', [['pull-up']], 3, COMPOUND, 150),
      b('Back', [['tbar-row-close'], ['tbar-row-wide']], 3, COMPOUND, 150, {
        notes: 'Both handle variations are logged as one superset round per working set.',
      }),
      b('Back', [['neutral-grip-lat-pulldown']], 3, COMPOUND, 120),
      b('Back', [['seated-cable-row', 'bent-over-barbell-row']], 3, COMPOUND, 120),
      b('Back', [['rope-straight-arm-pulldown']], 3, ISO, 75),
      b('Back', [['hyperextension']], 3, ISO, 75),
      b('Triceps', [['vhandle-overhead-extension']], 3, ISO, 75),
      b('Triceps', [['rope-pushdown', 'straight-bar-pushdown']], 3, ISO, 75),
      b('Triceps', [['cable-kickback']], 3, ISO, 60),
      b('Triceps', [['reverse-grip-pushdown', 'triceps-dip']], 3, ISO, 75, { notes: '2–3 sets.' }),
      b('Abs', [['machine-ab-crunch'], ['machine-side-crunch']], 3, ISO, 60, {
        notes: 'Superset: straight crunch then side crunch.',
      }),
      b('Abs', [['incline-situp']], 3, ISO, 60),
      b('Abs', [['russian-twist']], 3, ISO, 60, { notes: 'Reps per side.' }),
    ],
  },
  {
    key: 'upper_abs',
    name: 'Upper Body + Abs',
    focus: ['chest', 'back', 'biceps', 'triceps', 'abs'],
    cardio: { required: true, minMinutes: 10, maxMinutes: 20, defaultType: 'incline_walk' },
    notes: 'Extra upper-body session for the regular university schedule only.',
    blocks: [
      b('Chest', [['machine-chest-press']], 2, [8, 12], 120),
      b('Chest', [['standing-cable-fly']], 2, [12, 15], 75),
      b('Back', [['tbar-row-close']], 2, [8, 12], 120),
      b('Back', [['single-arm-cable-pulldown']], 2, [10, 15], 75),
      b('Biceps', [['incline-dumbbell-curl']], 2, [10, 12], 75),
      b('Triceps', [['rope-pushdown']], 2, [10, 15], 75),
      b('Abs', [['cable-crunch']], 2, [12, 15], 60),
      b('Abs', [['hanging-knee-raise']], 2, [12, 15], 60),
    ],
  },
];

// Weekly schedules: template key per weekday; null = rest day.
export const SCHEDULES = {
  university: {
    mon: 'legs_shoulders',
    tue: 'chest_biceps_forearms',
    wed: 'back_triceps_abs',
    thu: 'legs_shoulders',
    fri: 'upper_abs',
    sat: null,
    sun: null,
  },
  vacation: {
    mon: 'legs_shoulders',
    tue: 'chest_biceps_forearms',
    wed: 'back_triceps_abs',
    thu: 'legs_shoulders',
    fri: null,
    sat: 'chest_biceps_forearms',
    sun: 'back_triceps_abs',
  },
};

export const REST_LABELS = {
  university: { sat: 'Rest – University day', sun: 'Rest – University day' },
  vacation: { fri: 'Rest day' },
};
