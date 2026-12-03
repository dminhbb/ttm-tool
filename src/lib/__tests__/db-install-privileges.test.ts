import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

// The export script reads tables, keys and functions from a database, but not grants or row level security.
// Without these checks a new Supabase project built from the install file would be open to the anon key.
const { buildSql } = createRequire(`${process.cwd()}/package.json`)('./scripts/db-schema-export.js');

const read = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const hardening = read('db/migrations/20261209_close_supabase_data_api_access.sql').trim();
const emptySchema = { functions: [], migrations: ['20261209_close_supabase_data_api_access.sql'], sequences: [], tables: [], version: '17', views: [] };

/** The block must run inside the transaction, and before the file records the migration as applied. */
function assertHardens(sql: string) {
  const at = sql.indexOf(hardening);
  assert.ok(at > 0, 'the install SQL does not contain the access-closing migration verbatim');
  assert.ok(at > sql.indexOf('\nBEGIN;'), 'it must run inside the transaction');
  assert.ok(at < sql.indexOf('INSERT INTO schema_migrations'), 'it must run before the migration is recorded as applied');
}

test('a generated install file closes the Supabase Data API access itself', () => {
  assertHardens(buildSql(emptySchema, 'local'));
});

test('the committed install file closes the Supabase Data API access itself', () => {
  assertHardens(read('db/install/ttm-monitor-schema.sql'));
});
