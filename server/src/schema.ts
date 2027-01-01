import { readFile } from 'node:fs/promises';
import pool from './db.js';

// Check the writer without creating a test letter or reading any content.
const guestbookProbe = {
  text: `SELECT current_setting('transaction_read_only') = 'off'
           AND has_table_privilege('guestbook', 'INSERT')
           AND NOT row_security_active('guestbook') AS ready`,
  query_timeout: 3_000,
};

export async function checkGuestbook(): Promise<void> {
  const { rows } = await pool.query(guestbookProbe);
  if (rows[0]?.ready !== true) throw new Error('Guestbook unavailable');
}

// Use the very same SQL from the tsx migration CLI and the compiled server.
export async function applySchema(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const text = await readFile(new URL('../src/schema.sql', import.meta.url), 'utf8');
  // The pool bounds connection time. Also bound a stalled query after connecting.
  const migration = { text, query_timeout: 30_000 };
  await pool.query(migration);
  await checkGuestbook();
}
