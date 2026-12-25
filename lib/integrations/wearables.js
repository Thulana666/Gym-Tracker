// Wearable integration architecture.
//
// Health Connect is connected through the 666 Sync phone app (android/, lib/services/sync.js),
// which sends one WearableDay per date. mergeWearableDay() folds that into a RecoveryLog without
// ever overwriting what the athlete typed in. Another provider would verify its own OAuth token
// or webhook signature, build the same WearableDay list and merge it the same way.

import { addDays } from '../dates.js';

/**
 * @typedef {Object} WearableDay
 * @property {string} dateKey          local date the night ended on (YYYY-MM-DD)
 * @property {number|null} sleepHours
 * @property {number|null} hrAvg       beats per minute over the day, with hrMin and hrMax
 * @property {number|null} restingHr   beats per minute
 * @property {number|null} hrvMs       RMSSD in milliseconds
 * @property {number|null} steps
 * @property {number|null} totalKcal   all calories recorded, rest included
 * @property {number|null} activeKcal  calories recorded as activity
 * @property {string} source           provider key
 */

export const WEARABLE_PROVIDERS = [
  { key: 'apple_health', label: 'Apple Health', metrics: ['sleep', 'resting heart rate', 'HRV', 'steps'], transport: 'Health export file or companion app' },
  { key: 'health_connect', label: 'Google Health Connect', metrics: ['sleep', 'heart rate', 'HRV', 'steps', 'calories'], transport: '666 Sync phone app' },
  { key: 'garmin', label: 'Garmin', metrics: ['sleep', 'resting heart rate', 'HRV', 'steps'], transport: 'Garmin Health API (OAuth + push)' },
  { key: 'fitbit', label: 'Fitbit', metrics: ['sleep', 'resting heart rate', 'HRV', 'steps'], transport: 'Fitbit Web API (OAuth)' },
];

const num = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null);
const whole = (v, min, max) => num(typeof v === 'number' ? Math.round(v) : null, min, max);

/** Validates and normalises one provider day. Unknown or out-of-range values become null. */
export function normaliseDay(raw, source) {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.dateKey || '')) return null;
  return {
    dateKey: raw.dateKey,
    sleepHours: num(raw.sleepHours, 0, 16),
    hrAvg: whole(raw.hrAvg, 25, 250),
    hrMin: whole(raw.hrMin, 25, 250),
    hrMax: whole(raw.hrMax, 25, 250),
    restingHr: num(raw.restingHr, 25, 150),
    hrvMs: num(raw.hrvMs, 1, 300),
    steps: whole(raw.steps, 0, 150000),
    totalKcal: whole(raw.totalKcal, 0, 20000),
    activeKcal: whole(raw.activeKcal, 0, 20000),
    source,
  };
}

/**
 * Folds wearable data into a recovery log. Values the athlete entered win; wearable values
 * only fill gaps, and the source is recorded so the UI can label them as device data. The
 * device's own sleep time is kept beside the log's, so a corrected night updates the log and
 * emptying the sleep field brings the device value back.
 */
export function mergeWearableDay(existing, day) {
  if (!day) return existing || null;
  const base = existing ? { ...existing } : { dateKey: day.dateKey };
  const device = { ...(base.device || {}) };
  for (const k of ['hrAvg', 'hrMin', 'hrMax', 'restingHr', 'hrvMs', 'steps', 'totalKcal', 'activeKcal']) if (day[k] != null) device[k] = day[k];
  if (day.sleepHours != null) {
    device.sleepHours = Math.round(day.sleepHours * 10) / 10;
    if (base.sleepHours == null || device.sleepFromDevice) {
      base.sleepHours = device.sleepHours;
      device.sleepFromDevice = true;
    }
  }
  device.source = day.source;
  base.device = device;
  return base;
}

/** What a linked phone never sent, and what stopped more than three days before its newest day, so a gap can be explained. */
export function syncGaps(logs) {
  const last = (...keys) => logs.reduce((a, l) => (l.dateKey > a && keys.some((k) => l.device?.[k] != null) ? l.dateKey : a), '');
  const kinds = [
    { name: 'sleep', last: last('sleepHours') },
    { name: 'steps', last: last('steps') },
    { name: 'heart rate', last: last('hrMax', 'restingHr') },
    { name: 'calories', last: last('totalKcal', 'activeKcal') },
  ];
  const newest = kinds.reduce((a, k) => (k.last > a ? k.last : a), '');
  return { never: kinds.filter((k) => !k.last).map((k) => k.name), stopped: kinds.filter((k) => k.last && k.last < addDays(newest, -3)) };
}

/** The sleep fields to store when a check-in is saved: an empty field falls back to the device's value. */
export function checkInSleep(typed, device) {
  if (device?.sleepHours == null) return { sleepHours: typed };
  const sleepHours = typed ?? device.sleepHours;
  return { sleepHours, 'device.sleepFromDevice': sleepHours === device.sleepHours };
}

/** The log without its device data, or null when nothing else was in it. */
export function withoutDevice(log) {
  if (log.source === 'device') return null;
  const { device, ...rest } = log;
  return device?.sleepFromDevice ? { ...rest, sleepHours: null } : rest;
}
