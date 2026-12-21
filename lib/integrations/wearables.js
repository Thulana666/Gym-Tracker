// Wearable integration architecture.
//
// No provider is connected yet. Each provider adapter turns its own daily data into a
// WearableDay, and mergeWearableDay() folds that into a RecoveryLog without ever
// overwriting what the athlete typed in. A future route (e.g. POST /api/integrations/<provider>)
// would: verify the provider's OAuth token or webhook signature → adapter.toDays(payload) →
// mergeWearableDay(existing RecoveryLog, day) → upsert by { user, dateKey }.

/**
 * @typedef {Object} WearableDay
 * @property {string} dateKey          local date the night ended on (YYYY-MM-DD)
 * @property {number|null} sleepHours
 * @property {number|null} restingHr   beats per minute
 * @property {number|null} hrvMs       RMSSD in milliseconds
 * @property {number|null} steps
 * @property {string} source           provider key
 */

export const WEARABLE_PROVIDERS = [
  { key: 'apple_health', label: 'Apple Health', metrics: ['sleep', 'resting heart rate', 'HRV', 'steps'], transport: 'Health export file or companion app' },
  { key: 'health_connect', label: 'Google Health Connect', metrics: ['sleep', 'resting heart rate', 'steps'], transport: 'Android companion app' },
  { key: 'garmin', label: 'Garmin', metrics: ['sleep', 'resting heart rate', 'HRV', 'steps'], transport: 'Garmin Health API (OAuth + push)' },
  { key: 'fitbit', label: 'Fitbit', metrics: ['sleep', 'resting heart rate', 'HRV', 'steps'], transport: 'Fitbit Web API (OAuth)' },
];

const num = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null);

/** Validates and normalises one provider day. Unknown or out-of-range values become null. */
export function normaliseDay(raw, source) {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.dateKey || '')) return null;
  return {
    dateKey: raw.dateKey,
    sleepHours: num(raw.sleepHours, 0, 16),
    restingHr: num(raw.restingHr, 25, 150),
    hrvMs: num(raw.hrvMs, 1, 300),
    steps: num(raw.steps, 0, 150000),
    source,
  };
}

/**
 * Folds wearable data into a recovery log. Values the athlete entered win; wearable values
 * only fill gaps, and the source is recorded so the UI can label them as device data.
 */
export function mergeWearableDay(existing, day) {
  if (!day) return existing || null;
  const base = existing ? { ...existing } : { dateKey: day.dateKey };
  const device = { ...(base.device || {}) };
  for (const k of ['restingHr', 'hrvMs', 'steps']) if (day[k] != null) device[k] = day[k];
  if (base.sleepHours == null && day.sleepHours != null) {
    base.sleepHours = Math.round(day.sleepHours * 10) / 10;
    device.sleepFromDevice = true;
  }
  device.source = day.source;
  base.device = device;
  return base;
}
