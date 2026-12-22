import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODE_ALPHABET, formatCode, normaliseCode, inviteLink } from '../lib/invites.js';
import { inviteSchema, registerSchema } from '../lib/validators.js';

test('invite codes are read the same however they are typed', () => {
  assert.equal(formatCode('abcde23456'), 'ABCDE-23456');
  for (const typed of ['ABCDE-23456', ' abcde 23456 ', 'abcde23456', 'ABCDE–23456']) assert.equal(normaliseCode(typed), 'ABCDE23456');
  assert.equal(normaliseCode(undefined), '');
  assert.equal(normaliseCode('---'), '');
  assert.equal(formatCode('ABCDE'), 'ABCDE');
  assert.equal(formatCode(''), '');
  assert.equal(inviteLink('https://example.test', 'ABCDE23456'), 'https://example.test/register?invite=ABCDE-23456');
  assert.ok(!/[01OIL]/.test(CODE_ALPHABET), 'no characters that look alike');
});

test('an invite works for a set number of people', () => {
  assert.deepEqual(inviteSchema.parse({}), { note: '', maxUses: 1 });
  assert.equal(inviteSchema.parse({ note: ' Gym ', maxUses: 5 }).note, 'Gym');
  for (const maxUses of [0, 2, 11, 1000, '5']) assert.throws(() => inviteSchema.parse({ maxUses }));
  // A code is text only: an object here must never reach the database query.
  assert.throws(() => registerSchema.parse({ name: 'A', email: 'a@example.test', password: 'abcdefghij1', invite: { $ne: '' } }));
});
