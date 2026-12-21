import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exerciseUpdateSchema, sessionUpdateSchema, exerciseSchema } from '../lib/validators.js';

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

import { normaliseDay, mergeWearableDay } from '../lib/integrations/wearables.js';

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
