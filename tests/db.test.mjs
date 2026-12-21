import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dbNameFor, DEFAULT_DB } from '../lib/db.js';

test('a URI without a database gets the app database, not "test"', () => {
  assert.equal(dbNameFor('mongodb+srv://u:p@cluster0.abc.mongodb.net/?retryWrites=true&w=majority', {}), DEFAULT_DB);
  assert.equal(dbNameFor('mongodb+srv://u:p@cluster0.abc.mongodb.net', {}), DEFAULT_DB);
});

test('a URI that names a database keeps it', () => {
  assert.equal(dbNameFor('mongodb://127.0.0.1:27017/thulana666_e2e', {}), undefined);
  assert.equal(dbNameFor('mongodb+srv://u:p@cluster0.abc.mongodb.net/other?retryWrites=true', {}), undefined);
});

test('MONGODB_DB overrides the URI', () => {
  assert.equal(dbNameFor('mongodb://127.0.0.1:27017/thulana666', { MONGODB_DB: 'staging' }), 'staging');
});

test('multi-host URIs are left to the driver', () => {
  assert.equal(dbNameFor('mongodb://h1:27017,h2:27017/?replicaSet=rs0', {}), undefined);
});
