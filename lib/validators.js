import { z } from 'zod';
import { MUSCLE_KEYS, CATEGORIES, DIFFICULTIES, LOAD_TYPES, WEEKDAYS, CARDIO_TYPES, MEALS, PHOTO_CATEGORIES, TECHNIQUES, MODE_ICONS } from './constants.js';
import { INVITE_USES } from './invites.js';

export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
export const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
export const clientId = z.string().min(8).max(64);
const num = (min, max) => z.number().min(min).max(max);
const optNum = (min, max) => num(min, max).nullable().optional();
const scale = optNum(1, 5);
const text = (max) => z.string().trim().max(max);

// Zod 4 still applies .default() inside .partial(), so a PUT carrying one field would reset every
// other defaulted field. patchOf() drops top-level defaults first: absent keys stay absent.
function stripDefault(f) {
  const t = f.def.type;
  if (t === 'default' || t === 'prefault' || t === 'optional') return stripDefault(f.unwrap());
  if (t === 'nullable') return stripDefault(f.unwrap()).nullable();
  return f;
}
export function patchOf(schema) {
  const shape = {};
  for (const [k, f] of Object.entries(schema.shape)) shape[k] = stripDefault(f).optional();
  return z.object(shape);
}

// ---------- Auth ----------
export const registerSchema = z.object({
  name: text(80).min(1, 'Name is required'),
  email: z.email('Enter a valid email').max(200),
  password: z.string().min(10, 'Password must be at least 10 characters').max(200),
  invite: z.string().max(60).optional(),
});
export const inviteSchema = z.object({
  note: text(60).default(''),
  maxUses: z.union(INVITE_USES.map((n) => z.literal(n))).default(1),
});
export const loginSchema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(1, 'Password is required').max(200),
});
export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(10, 'New password must be at least 10 characters').max(200),
});

// ---------- Profile ----------
const rangeSchema = z.object({ min: num(1, 100), max: num(1, 100) }).refine((r) => r.min <= r.max, 'Min must be ≤ max');
export const profileSchema = z
  .object({
    name: text(80).min(1),
    avatarFileId: objectId.nullable(),
    age: optNum(10, 100),
    sex: z.enum(['male', 'female', 'unspecified']),
    heightCm: num(100, 250),
    startWeightKg: optNum(25, 300),
    targetWeightKg: optNum(25, 300),
    goal: z.enum(['lean_bulk', 'recomp', 'cut', 'maintain', 'strength']),
    trainingStyle: text(80),
    experience: z.enum(['beginner', 'intermediate', 'advanced']),
    trainingDays: text(80),
    units: z.enum(['kg', 'lb']),
    repRanges: z.object({ compound: rangeSchema, isolation: rangeSchema, calves: rangeSchema }),
    restDefaults: z.object({ compound: num(0, 900), isolation: num(0, 900), superset: num(0, 900) }),
    intensity: z.object({ targetRir: num(0, 5), trackRpe: z.boolean() }),
    nutrition: z.object({
      calories: num(0, 10000),
      proteinG: num(0, 600),
      carbsG: num(0, 1500),
      fatG: num(0, 500),
      fibreG: num(0, 150),
      waterMl: num(0, 10000),
      surplusKcal: num(-1500, 1500),
      activityFactor: num(1, 2.5),
      preferences: text(500),
    }).partial(),
    prefs: z.object({
      theme: z.enum(['dark', 'light']),
      animations: z.enum(['full', 'reduced', 'off']),
      sound: z.boolean(),
      vibration: z.boolean(),
      autoRestTimer: z.boolean(),
      wakeLock: z.boolean(),
      prAlerts: z.boolean(),
      restNotify: z.boolean(),
      lockScreen: z.boolean(),
      progressionSessions: num(1, 3),
    }).partial(),
    onboarded: z.boolean(),
  })
  .partial();

// ---------- Push notifications ----------
// The server posts to this address, so only the browsers' own push services are accepted.
const PUSH_HOSTS = /^(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|web\.push\.apple\.com)$/;
export const pushEndpoint = z
  .string()
  .max(1000)
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === 'https:' && !u.port && !u.username && PUSH_HOSTS.test(u.hostname);
    } catch {
      return false;
    }
  }, 'Unsupported push service');
export const pushDeviceSchema = z.object({
  endpoint: pushEndpoint,
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
});
export const pushTargetSchema = z.object({ endpoint: pushEndpoint });
/** `endsAt` identifies the rest (null cancels); `inMs` is how long is left, so clocks need not agree. */
export const restAlertSchema = z.object({
  endpoint: pushEndpoint,
  endsAt: num(0, 1e14).nullable(),
  inMs: num(0, 3600000).default(0),
});

// ---------- Exercises ----------
export const exerciseSchema = z.object({
  name: text(100).min(1, 'Name is required'),
  primary: z.enum(MUSCLE_KEYS),
  secondary: z.array(z.enum(MUSCLE_KEYS)).max(6).default([]),
  involvement: z.array(z.object({ muscle: z.enum(MUSCLE_KEYS), factor: num(0, 1) })).max(6).optional(),
  equipment: text(40).default('none'),
  category: z.enum(CATEGORIES).default('isolation'),
  difficulty: z.enum(DIFFICULTIES).default('intermediate'),
  loadType: z.enum(LOAD_TYPES).default('weighted'),
  repMin: num(1, 100).default(10),
  repMax: num(1, 100).default(15),
  increment: optNum(0, 50),
  instructions: z.array(text(400)).max(12).default([]),
  tips: z.array(text(300)).max(12).default([]),
  mistakes: z.array(text(300)).max(12).default([]),
  variations: z.array(text(100)).max(20).default([]),
  alternatives: z.array(text(80)).max(20).default([]),
  notes: text(2000).default(''),
  favorite: z.boolean().default(false),
  imageFileId: objectId.nullable().optional(),
  parentKey: text(80).optional(),
  demo: text(80).optional(),
});
export const exerciseUpdateSchema = patchOf(exerciseSchema).extend({ archived: z.boolean().optional() });

// ---------- Programme ----------
const slotSchema = z.object({ options: z.array(objectId).min(1).max(6), selected: z.number().int().min(0).max(5).default(0) });
const blockSchema = z.object({
  _id: objectId.optional(),
  section: text(40).default(''),
  kind: z.enum(['straight', 'superset']),
  slots: z.array(slotSchema).min(1).max(4),
  sets: num(1, 12),
  repMin: num(1, 100),
  repMax: num(1, 100),
  restSec: num(0, 900),
  technique: z.enum(TECHNIQUES.map((t) => t.key)).default('none'),
  notes: text(300).default(''),
});
const templateSchema = z.object({
  _id: objectId.optional(),
  key: text(60).optional(),
  name: text(80).min(1, 'Template name is required'),
  focus: z.array(z.enum(MUSCLE_KEYS)).max(12).default([]),
  cardio: z.object({
    required: z.boolean(),
    minMinutes: num(0, 180),
    maxMinutes: num(0, 180),
    defaultType: text(40),
  }),
  notes: text(500).default(''),
  blocks: z.array(blockSchema).max(40),
});
const week = z.object(Object.fromEntries(WEEKDAYS.map((d) => [d, objectId.nullable()])));
const modeKey = z.string().regex(/^[a-z0-9_-]{1,40}$/i, 'Unknown schedule mode');
export const programSchema = z.object({
  name: text(80).min(1),
  templates: z.array(templateSchema).min(1).max(20),
  schedules: z.record(modeKey, week),
});
export const modeSchema = z.object({ mode: modeKey });
export const scheduleModeSchema = z.object({
  label: text(40).min(1, 'Give the mode a name.'),
  icon: z.enum(MODE_ICONS).default('calendar'),
  week,
});
export const scheduleModeUpdateSchema = patchOf(scheduleModeSchema);
export const overrideSchema = z.object({ dateKey, templateId: objectId.nullable(), note: text(200).default('') });
export const rescheduleSchema = z.object({ from: dateKey, to: dateKey });

// ---------- Workout sessions ----------
const stage = z.object({ weightKg: num(0, 1000), reps: z.number().int().min(0).max(500) });
const part = z.object({ stages: z.array(stage).max(10), rir: optNum(0, 10), rpe: optNum(1, 10) });
const setSchema = z.object({
  setNumber: z.number().int().min(1).max(50).optional(),
  isWarmup: z.boolean().default(false),
  completed: z.boolean().default(false),
  completedAt: z.string().max(40).nullable().optional(),
  notes: text(300).default(''),
  parts: z.array(part).max(4),
});
const exSnap = z.object({
  exerciseId: objectId,
  name: text(120),
  primary: z.enum(MUSCLE_KEYS),
  secondary: z.array(z.enum(MUSCLE_KEYS)).max(6).default([]),
  equipment: text(40).optional(),
  loadType: z.enum(LOAD_TYPES).default('weighted'),
});
const entrySchema = z.object({
  blockId: text(64).optional(),
  section: text(40).default(''),
  kind: z.enum(['straight', 'superset']),
  order: z.number().int().min(0).max(100).optional(),
  skipped: z.boolean().default(false),
  notes: text(500).default(''),
  targetSets: num(0, 30).optional(),
  repMin: num(0, 100).optional(),
  repMax: num(0, 100).optional(),
  restSec: num(0, 900).optional(),
  technique: text(40).optional(),
  exercises: z.array(exSnap).min(1).max(4),
  sets: z.array(setSchema).max(30),
});
export const cardioSnapSchema = z.object({
  type: z.enum(CARDIO_TYPES.map((c) => c.key)),
  minutes: num(1, 600),
  distanceKm: optNum(0, 300),
  speedKmh: optNum(0, 60),
  inclinePct: optNum(0, 40),
  avgHr: optNum(30, 230),
  calories: optNum(0, 5000),
  intensity: z.enum(['low', 'moderate', 'high']).default('moderate'),
});
export const sessionSchema = z.object({
  clientId,
  templateId: objectId.nullable().optional(),
  templateName: text(80).default('Workout'),
  scheduleMode: modeKey.optional(),
  dateKey,
  startedAt: z.string().max(40),
  endedAt: z.string().max(40).nullable().optional(),
  durationSec: num(0, 60 * 60 * 12).default(0),
  pausedSec: num(0, 60 * 60 * 12).default(0),
  bodyweightKg: optNum(25, 300),
  notes: text(1000).default(''),
  entries: z.array(entrySchema).max(40),
  cardio: cardioSnapSchema.nullable().optional(),
});
export const sessionUpdateSchema = patchOf(sessionSchema.omit({ clientId: true }));
export const duplicateSchema = z.object({ dateKey, clientId });
export const decisionSchema = z.object({
  exerciseId: objectId,
  basedOnSessionId: objectId,
  fromWeightKg: num(0, 1000),
  toWeightKg: num(0, 1000),
  status: z.enum(['accepted', 'rejected']),
});

// ---------- Body ----------
const cm = optNum(5, 300);
export const measurementSchema = z.object({
  clientId: clientId.optional(),
  dateKey,
  weightKg: optNum(25, 300),
  heightCm: optNum(100, 250),
  chest: cm,
  shoulders: cm,
  waist: cm,
  hips: cm,
  neck: cm,
  bicepL: cm,
  bicepR: cm,
  forearmL: cm,
  forearmR: cm,
  thighL: cm,
  thighR: cm,
  calfL: cm,
  calfR: cm,
  bodyFatPct: optNum(2, 70),
  skeletalMuscleKg: optNum(5, 150),
  fatMassKg: optNum(1, 200),
  leanMassKg: optNum(10, 200),
  notes: text(500).default(''),
});
export const photoMetaSchema = z.object({
  dateKey,
  category: z.enum(PHOTO_CATEGORIES.map((p) => p.key)),
  note: text(300).default(''),
  weightKg: optNum(25, 300),
  milestone: text(80).optional(),
});

// ---------- Nutrition ----------
const per100 = z.object({ kcal: num(0, 1000), protein: num(0, 100), carbs: num(0, 100), fat: num(0, 100), fibre: num(0, 100).default(0) });
export const foodSchema = z.object({
  name: text(100).min(1, 'Food name is required'),
  category: text(30).default('other'),
  per100,
  servingG: optNum(1, 2000),
  servingLabel: text(60).optional(),
});
const macros = { kcal: num(0, 20000), protein: num(0, 2000), carbs: num(0, 3000), fat: num(0, 1000), fibre: num(0, 500).default(0) };
export const nutritionLogSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('food'),
    clientId: clientId.optional(),
    dateKey,
    meal: z.enum(MEALS.map((m) => m.key)),
    foodId: objectId.nullable().optional(),
    name: text(120).min(1),
    grams: optNum(0, 5000),
    ...macros,
  }),
  z.object({ kind: z.literal('water'), clientId: clientId.optional(), dateKey, waterMl: num(1, 5000) }),
]);
const mealItem = z.object({ foodId: objectId.nullable().optional(), name: text(120), grams: optNum(0, 5000), ...macros });
export const savedMealSchema = z.object({
  name: text(80).min(1, 'Meal name is required'),
  meal: z.enum(MEALS.map((m) => m.key)).default('lunch'),
  items: z.array(mealItem).min(1).max(40),
  favorite: z.boolean().default(false),
});
export const mealPlanSchema = z.object({
  days: z.object(
    Object.fromEntries(WEEKDAYS.map((d) => [d, z.array(z.object({ meal: z.enum(MEALS.map((m) => m.key)), savedMealId: objectId })).max(12)]))
  ),
});
export const copyDaySchema = z.object({ from: dateKey, to: dateKey });
export const applyPlanSchema = z.object({ dateKey });

// ---------- Cardio / recovery ----------
export const cardioSchema = cardioSnapSchema.extend({
  clientId: clientId.optional(),
  dateKey,
  maxHr: optNum(30, 240),
  notes: text(300).default(''),
});
// What the 666 Sync phone app sends. Each number is range-checked by normaliseDay(), so one odd reading does not refuse the rest.
export const syncLinkSchema = z.object({ code: z.string().max(40), name: text(60).default('') });
export const syncDaysSchema = z.object({ days: z.array(z.looseObject({ dateKey })).max(40) });
export const recoverySchema = z.object({
  dateKey,
  sleepHours: optNum(0, 16),
  sleepQuality: scale,
  soreness: scale,
  fatigue: scale,
  energy: scale,
  stress: scale,
  sorenessAreas: z.array(z.enum(MUSCLE_KEYS)).max(14).default([]),
  restDay: z.boolean().default(false),
  notes: text(500).default(''),
});
