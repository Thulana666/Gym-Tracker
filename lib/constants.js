// Shared constants (server + client). No imports so plain Node tests can load this file.

// Identifies a JSON backup. Backups made before the rename to 666 Fitness say THULANA_666;
// both restore.
export const BACKUP_APP_ID = '666_FITNESS';
export const BACKUP_APP_IDS = [BACKUP_APP_ID, 'THULANA_666'];

// The code that links a phone running 666 Sync.
export const SYNC_CODE_LENGTH = 8;
export const SYNC_CODE_MINUTES = 10;

export const MUSCLES = [
  { key: 'chest', label: 'Chest' },
  { key: 'back', label: 'Back' },
  { key: 'shoulders', label: 'Shoulders' },
  { key: 'traps', label: 'Traps' },
  { key: 'biceps', label: 'Biceps' },
  { key: 'triceps', label: 'Triceps' },
  { key: 'forearms', label: 'Forearms' },
  { key: 'quads', label: 'Quadriceps' },
  { key: 'hamstrings', label: 'Hamstrings' },
  { key: 'glutes', label: 'Glutes' },
  { key: 'adductors', label: 'Adductors' },
  { key: 'calves', label: 'Calves' },
  { key: 'abs', label: 'Abs' },
  { key: 'cardio', label: 'Cardio' },
];
export const MUSCLE_KEYS = MUSCLES.map((m) => m.key);
export const MUSCLE_LABEL = Object.fromEntries(MUSCLES.map((m) => [m.key, m.label]));

export const EQUIPMENT = [
  { key: 'barbell', label: 'Barbell', increment: 2.5 },
  { key: 'ez-bar', label: 'EZ-bar', increment: 2.5 },
  { key: 'dumbbell', label: 'Dumbbell', increment: 2 },
  { key: 'kettlebell', label: 'Kettlebell', increment: 4 },
  { key: 'machine', label: 'Machine', increment: 2.5 },
  { key: 'plate-loaded', label: 'Plate-loaded', increment: 5 },
  { key: 'smith', label: 'Smith machine', increment: 2.5 },
  { key: 'cable', label: 'Cable', increment: 2.5 },
  { key: 'bodyweight', label: 'Bodyweight', increment: 2.5 },
  { key: 'cardio-machine', label: 'Cardio machine', increment: 0 },
  { key: 'none', label: 'None', increment: 0 },
];
export const EQUIPMENT_LABEL = Object.fromEntries(EQUIPMENT.map((e) => [e.key, e.label]));
export const EQUIPMENT_INCREMENT = Object.fromEntries(EQUIPMENT.map((e) => [e.key, e.increment]));

// What to type in the weight box, so every session of an exercise is logged the same way.
// Records, volume and progression all compare these numbers directly, and the increments
// above assume them (2 kg is the next dumbbell up; 5 kg plate-loaded is 2.5 kg a side).
const WEIGHT_HINT = {
  barbell: 'total, bar included',
  'ez-bar': 'total, bar included',
  smith: 'total, bar included',
  dumbbell: 'one dumbbell',
  kettlebell: 'one kettlebell',
  'plate-loaded': 'all plates, both sides',
  machine: 'the stack number',
  cable: 'the stack number',
};

/** Short "Weight: …" hint for an exercise, or '' when there is nothing useful to say. */
export function weightHint(exercise) {
  if (!exercise || exercise.loadType === 'duration') return '';
  if (exercise.loadType === 'bodyweight') return 'added weight only';
  return WEIGHT_HINT[exercise.equipment] || '';
}

export const CATEGORIES = ['compound', 'isolation', 'cardio'];
export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'];
export const LOAD_TYPES = ['weighted', 'bodyweight', 'duration'];

export const TECHNIQUES = [
  { key: 'none', label: 'Straight sets' },
  { key: 'dropset_last', label: 'Dropset on final set' },
  { key: 'dropset_all', label: 'Dropset every set' },
  { key: 'optional_dropset_or_21s', label: 'Optional dropset or 21s' },
];
export const TECHNIQUE_LABEL = Object.fromEntries(TECHNIQUES.map((t) => [t.key, t.label]));

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const WEEKDAY_LABEL = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

// The modes every programme starts with. The athlete can rename, remove and add to them.
export const DEFAULT_MODES = [
  { key: 'university', label: 'University', icon: 'graduation' },
  { key: 'vacation', label: 'Vacation', icon: 'sun' },
];
export const MODE_ICONS = ['graduation', 'sun', 'book', 'briefcase', 'home', 'plane', 'moon', 'dumbbell', 'calendar'];
export const MAX_MODES = 10;

export const GOALS = [
  { key: 'lean_bulk', label: 'Lean bulk' },
  { key: 'recomp', label: 'Body recomposition' },
  { key: 'cut', label: 'Fat loss' },
  { key: 'maintain', label: 'Maintenance' },
  { key: 'strength', label: 'Strength focus' },
];
export const GOAL_LABEL = Object.fromEntries(GOALS.map((g) => [g.key, g.label]));

export const EXPERIENCE = [
  { key: 'beginner', label: 'Beginner (< 1 year)' },
  { key: 'intermediate', label: 'Intermediate (1–3 years)' },
  { key: 'advanced', label: 'Advanced (3+ years)' },
];

export const MEALS = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'pre', label: 'Pre-workout' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'post', label: 'Post-workout' },
  { key: 'dinner', label: 'Dinner' },
  { key: 'snacks', label: 'Snacks' },
];
export const MEAL_LABEL = Object.fromEntries(MEALS.map((m) => [m.key, m.label]));

export const CARDIO_TYPES = [
  { key: 'treadmill', label: 'Treadmill' },
  { key: 'incline_walk', label: 'Incline walking' },
  { key: 'cycling', label: 'Stationary cycling' },
  { key: 'outdoor_walk', label: 'Outdoor walking' },
  { key: 'running', label: 'Running' },
  { key: 'stair_climber', label: 'Stair climber' },
  { key: 'elliptical', label: 'Elliptical' },
  { key: 'other', label: 'Other cardio' },
];
export const CARDIO_LABEL = Object.fromEntries(CARDIO_TYPES.map((c) => [c.key, c.label]));

export const PHOTO_CATEGORIES = [
  { key: 'front_relaxed', label: 'Front relaxed' },
  { key: 'front_double_biceps', label: 'Front double biceps' },
  { key: 'side_chest', label: 'Side chest' },
  { key: 'side_relaxed', label: 'Side relaxed' },
  { key: 'back_relaxed', label: 'Back relaxed' },
  { key: 'back_double_biceps', label: 'Back double biceps' },
  { key: 'other', label: 'Other' },
];
/** Poses by viewing side; a pose belongs to the group its key starts with. */
export const POSE_GROUPS = [
  { key: 'front', label: 'Front' },
  { key: 'side', label: 'Side' },
  { key: 'back', label: 'Back' },
  { key: 'other', label: 'Other' },
];
export const PHOTO_LABEL = Object.fromEntries(PHOTO_CATEGORIES.map((p) => [p.key, p.label]));

// Body measurement fields (cm unless noted). `pair` groups left/right for display.
export const MEASUREMENT_FIELDS = [
  { key: 'chest', label: 'Chest' },
  { key: 'shoulders', label: 'Shoulders' },
  { key: 'waist', label: 'Waist' },
  { key: 'hips', label: 'Hips' },
  { key: 'neck', label: 'Neck' },
  { key: 'bicepL', label: 'Left bicep' },
  { key: 'bicepR', label: 'Right bicep' },
  { key: 'forearmL', label: 'Left forearm' },
  { key: 'forearmR', label: 'Right forearm' },
  { key: 'thighL', label: 'Left thigh' },
  { key: 'thighR', label: 'Right thigh' },
  { key: 'calfL', label: 'Left calf' },
  { key: 'calfR', label: 'Right calf' },
];
export const COMPOSITION_FIELDS = [
  { key: 'bodyFatPct', label: 'Body fat', unit: '%' },
  { key: 'skeletalMuscleKg', label: 'Skeletal muscle mass', unit: 'kg' },
  { key: 'fatMassKg', label: 'Fat mass', unit: 'kg' },
  { key: 'leanMassKg', label: 'Lean body mass', unit: 'kg' },
];

export const RANGES = [
  { key: '7d', label: '7D', days: 7 },
  { key: '30d', label: '30D', days: 30 },
  { key: '90d', label: '90D', days: 90 },
  { key: '6m', label: '6M', days: 182 },
  { key: '1y', label: '1Y', days: 365 },
  { key: 'all', label: 'All', days: null },
];

export const RECOVERY_SCALES = [
  { key: 'sleepQuality', label: 'Sleep quality', low: 'Poor', high: 'Great', higherIsBetter: true },
  { key: 'soreness', label: 'Muscle soreness', low: 'None', high: 'Very sore', higherIsBetter: false },
  { key: 'fatigue', label: 'General fatigue', low: 'Fresh', high: 'Exhausted', higherIsBetter: false },
  { key: 'energy', label: 'Energy level', low: 'Flat', high: 'High', higherIsBetter: true },
  { key: 'stress', label: 'Stress', low: 'Calm', high: 'High', higherIsBetter: false },
];

// Lifts highlighted on the dashboard and records page (library keys).
export const KEY_LIFTS = [
  'smith-machine-squat',
  'hack-squat',
  'flat-barbell-bench-press',
  'machine-chest-press',
  'incline-bench-press',
  'shoulder-press',
  'romanian-deadlift',
  'dumbbell-rdl',
  'pull-up',
  'tbar-row-close',
  'tbar-row-wide',
];
