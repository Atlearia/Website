import pg from 'pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config();

// The shared pooler uses Supabase's own CA. Limit that trust to this Postgres
// connection and keep node-postgres's certificate and hostname checks enabled.
export function databaseUrl(raw: string | undefined) {
  if (!raw) return raw;
  let url: URL;
  try { url = new URL(raw); }
  catch { throw new Error('Invalid DATABASE_URL'); }
  if (!url.hostname.endsWith('.pooler.supabase.com') || url.searchParams.has('sslrootcert')) return raw;
  url.searchParams.set('sslmode', 'verify-full');
  url.searchParams.set('sslrootcert', fileURLToPath(new URL('../certs/prod-ca-2021.crt', import.meta.url)));
  return url.href;
}

const pool = new pg.Pool({
  connectionString: databaseUrl(process.env.DATABASE_URL),
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
});

pool.on('error', () => {
  console.error('PG pool error');
});

export default pool;
