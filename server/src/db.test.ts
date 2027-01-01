import { X509Certificate } from 'node:crypto';
import pg from 'pg';
import { it, expect } from 'vitest';
import { databaseUrl } from './db.js';

it('verifies shared pooler connections with the Supabase root and normal hostname checks', () => {
  const uri = databaseUrl('postgresql://db.ca-central-1.pooler.supabase.com:5432/postgres?application_name=api')!;
  const parsed = new URL(uri);
  expect(parsed.searchParams.get('sslmode')).toBe('verify-full');
  expect(parsed.searchParams.get('application_name')).toBe('api');
  const {ssl} = new pg.Client({connectionString: uri});
  if (!ssl || typeof ssl !== 'object' || typeof ssl.ca !== 'string') throw Error('Missing CA');
  expect(ssl.rejectUnauthorized).not.toBe(false);
  expect(ssl.checkServerIdentity).toBeUndefined();
  const root = new X509Certificate(ssl.ca);
  expect(root.ca).toBe(true);
  expect(root.subject).toContain('Supabase Root 2021 CA');
});

it('leaves other databases and explicitly configured roots alone', () => {
  for (const raw of [undefined, 'postgresql://localhost/ci',
    'postgresql://notpooler.supabase.com/postgres',
    'postgresql://test.pooler.supabase.com/postgres?sslmode=verify-full&sslrootcert=custom.crt']) {
    expect(databaseUrl(raw)).toBe(raw);
  }
});
