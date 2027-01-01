import pool from './db.js';
import { applySchema } from './schema.js';

// CI and manual migrations must still fail immediately on a database error.
try {
  await applySchema();
  console.log('Migration complete');
} catch {
  console.error('Database migration failed');
  process.exitCode = 1;
} finally {
  await pool.end();
}
