import { test } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';

// The migration-smoke workflow runs this read-only check after the second migration.
test('portfolio tables deny public Data API access by default', async () => {
  const client = new pg.Client({connectionString: process.env.DATABASE_URL});
  await client.connect();
  try {
    const expected = ['attempts', 'guestbook', 'sessions', 'users', 'visitor_log'];
    const { rows } = await client.query(
      `SELECT c.relname, c.relrowsecurity
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = current_schema() AND c.relname = ANY($1)
       ORDER BY c.relname`, [expected]);
    assert.deepEqual(rows.map(row => row.relname), expected);
    for (const row of rows) assert.equal(row.relrowsecurity, true, row.relname);
  } finally {
    await client.end();
  }
});
