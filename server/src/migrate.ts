import pg from 'pg';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import dotenv from 'dotenv';

dotenv.config();

const __dirname = dirname(fileURLToPath(import.meta.url));

async function migrate() {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

  try {
    const sql = readFileSync(join(__dirname, 'schema.sql'), 'utf-8');
    await pool.query(sql);
    console.log('Migration complete');
  } catch (err) {
    // Connection errors can contain tenant names, hosts and supplied usernames.
    const code = err instanceof Error && 'code' in err ? String(err.code) : '';
    console.error('Database migration failed', /^[A-Z0-9_]{3,24}$/.test(code) ? code : '');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

migrate();
