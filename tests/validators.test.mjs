import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exerciseUpdateSchema, sessionUpdateSchema, exerciseSchema, scheduleModeSchema, scheduleModeUpdateSchema, modeSchema } from '../lib/validators.js';

test('partial updates never fill in defaults for fields that were not sent', () => {
  assert.deepEqual(exerciseUpdateSchema.parse({ favorite: true }), { favorite: true });
  assert.deepEqual(sessionUpdateSchema.parse({ notes: 'Felt strong' }), { notes: 'Felt strong' });
});

test('partial updates still validate the fields that were sent', () => {
  assert.throws(() => exerciseUpdateSchema.parse({ name: '' }));
  assert.throws(() => sessionUpdateSchema.parse({ durationSec: -5 }));
  assert.deepEqual(exerciseUpdateSchema.parse({ imageFileId: null }), { imageFileId: null });
});

test('create schemas keep their defaults', () => {
  const ex = exerciseSchema.parse({ name: 'Cable Fly', primary: 'chest' });
  assert.equal(ex.category, 'isolation');
  assert.deepEqual(ex.instructions, []);
});

import { normaliseDay, mergeWearableDay, checkInSleep, withoutDevice, syncGaps } from '../lib/integrations/wearables.js';
import { readiness, recoveryObservations } from '../lib/calc/recovery.js';

test('wearable data fills gaps but never overwrites what the athlete entered', () => {
  const day = normaliseDay({ dateKey: '2026-12-20', sleepHours: 6.83, restingHr: 52, hrvMs: 900 }, 'garmin');
  assert.equal(day.hrvMs, null, 'out-of-range HRV is dropped');
  const typed = mergeWearableDay({ dateKey: '2026-12-20', sleepHours: 7.5 }, day);
  assert.equal(typed.sleepHours, 7.5);
  assert.equal(typed.device.restingHr, 52);
  const empty = mergeWearableDay(null, day);
  assert.equal(empty.sleepHours, 6.8);
  assert.equal(empty.device.sleepFromDevice, true);
  assert.equal(normaliseDay({ dateKey: 'yesterday' }, 'garmin'), null);
});

test('heart rate and calories are kept as recorded, and odd readings are dropped one by one', () => {
  const day = normaliseDay({ dateKey: '2026-12-20', hrAvg: 71.6, hrMin: 48, hrMax: 400, totalKcal: 2310.4, activeKcal: -5 }, 'health_connect');
  assert.deepEqual([day.hrAvg, day.hrMin, day.hrMax, day.totalKcal, day.activeKcal], [72, 48, null, 2310, null]);
  const { device } = mergeWearableDay({ dateKey: '2026-12-20', device: { source: 'health_connect', hrMax: 151, activeKcal: 400, steps: 10 } }, day);
  assert.deepEqual(device, { source: 'health_connect', hrAvg: 72, hrMin: 48, hrMax: 151, totalKcal: 2310, activeKcal: 400, steps: 10 }, 'a missing number does not wipe an earlier one');
  assert.equal(normaliseDay({ dateKey: '2026-12-20', hrAvg: '70', totalKcal: null }, 'health_connect').hrAvg, null);
});

test('what never arrived or stopped arriving is named, a day or two late is not', () => {
  const log = (dateKey, device) => ({ dateKey, device });
  const logs = [log('2026-12-01', { sleepHours: 6.6, steps: 1800 }), log('2026-12-22', { hrMin: 73, hrMax: 178 }), log('2026-12-25', { steps: 96 }), { dateKey: '2026-12-25', sleepHours: 8 }];
  assert.deepEqual(syncGaps(logs), { never: ['calories'], stopped: [{ name: 'sleep', last: '2026-12-01' }] });
  // Nothing newer at all means the phone has not synced, which the page says elsewhere.
  assert.deepEqual(syncGaps(logs.slice(0, 1)), { never: ['heart rate', 'calories'], stopped: [] });
  assert.deepEqual(syncGaps([]).stopped, []);
});

test('a corrected night follows the device, until the athlete types their own', () => {
  const night = (h) => normaliseDay({ dateKey: '2026-12-20', sleepHours: h }, 'health_connect');
  const first = mergeWearableDay(null, night(5));
  const later = mergeWearableDay(first, night(7.52));
  assert.equal(later.sleepHours, 7.5, 'the device replaces its own earlier value');
  assert.deepEqual(checkInSleep(6, later.device), { sleepHours: 6, 'device.sleepFromDevice': false });
  assert.deepEqual(checkInSleep(null, later.device), { sleepHours: 7.5, 'device.sleepFromDevice': true }, 'an empty field uses the device');
  assert.deepEqual(checkInSleep(6, undefined), { sleepHours: 6 });
  const typed = { ...later, sleepHours: 6, device: { ...later.device, sleepFromDevice: false } };
  const again = mergeWearableDay(typed, night(8));
  assert.equal(again.sleepHours, 6, 'typed sleep stays');
  assert.equal(again.device.sleepHours, 8, 'the device value is kept beside it');
  assert.equal(mergeWearableDay(first, normaliseDay({ dateKey: '2026-12-20', steps: 4000.4 }, 'health_connect')).device.sleepHours, 5, 'steps alone do not remove the night');
});

test('taking the device data away leaves only what the athlete entered', () => {
  const device = { source: 'health_connect', steps: 9000, sleepHours: 7, sleepFromDevice: true };
  assert.equal(withoutDevice({ dateKey: '2026-12-20', source: 'device', sleepHours: 7, device }), null);
  assert.deepEqual(withoutDevice({ source: 'manual', sleepHours: 7, soreness: 2, device }), { source: 'manual', sleepHours: null, soreness: 2 });
  assert.deepEqual(withoutDevice({ source: 'manual', sleepHours: 6, device: { ...device, sleepFromDevice: false } }), { source: 'manual', sleepHours: 6 });
});

test('a day that only a phone filled in is not a check-in', () => {
  const device = (dateKey) => ({ dateKey, source: 'device', sleepHours: 8, device: { source: 'health_connect', sleepHours: 8 } });
  assert.equal(readiness(device('2026-12-20')), null, 'no readiness from sleep alone');
  assert.ok(readiness({ dateKey: '2026-12-20', source: 'manual', sleepHours: 8 }).score > 0);
  const tired = ['2026-12-15', '2026-12-16', '2026-12-17'].map((dateKey) => ({ dateKey, fatigue: 5 }));
  const texts = recoveryObservations({ logs: [...tired, device('2026-12-18'), device('2026-12-19'), device('2026-12-20')], today: '2026-12-20' }).map((o) => o.text);
  assert.ok(texts.some((t) => t.includes('last three check-ins')), 'phone days do not push check-ins out');
  assert.ok(texts.some((t) => t.includes('averaged 8 h')), 'their nights count towards average sleep');
});

test('schedule modes need a name and a full week, and an edit may send only one of them', () => {
  const week = { mon: null, tue: null, wed: 'a'.repeat(24), thu: null, fri: null, sat: null, sun: null };
  assert.deepEqual(scheduleModeSchema.parse({ label: '  Exams ', week }), { label: 'Exams', icon: 'calendar', week });
  assert.throws(() => scheduleModeSchema.parse({ label: '   ', week }));
  assert.throws(() => scheduleModeSchema.parse({ label: 'Exams', week: { mon: null } }));
  assert.throws(() => scheduleModeSchema.parse({ label: 'Exams', week, icon: 'nope' }));
  assert.deepEqual(scheduleModeUpdateSchema.parse({ label: 'Finals' }), { label: 'Finals' });
  assert.throws(() => scheduleModeUpdateSchema.parse({ label: ' ' }));
  // Keys become part of a database path, so nothing but plain characters gets through.
  for (const mode of ['a.b', '$set', '', 'x'.repeat(41)]) assert.throws(() => modeSchema.parse({ mode }));
});
