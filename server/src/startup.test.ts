import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { expect, it, vi } from 'vitest';

const { query, sleep } = vi.hoisted(() => ({ query: vi.fn(), sleep: vi.fn() }));
vi.mock('./db.js', () => ({ default: { query } }));
vi.mock('node:timers/promises', () => ({ setTimeout: sleep }));

it('keeps liveness independent of migrations and reports real readiness after recovery', async () => {
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost/mock');
  vi.stubEnv('IP_HASH_KEY', 'startup-test-only');
  vi.stubEnv('ADMIN_KEY', 'test-admin');
  const { default: app, initializeDatabase } = await import('./index.js');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const logs = vi.spyOn(console, 'error').mockImplementation(() => {});
  const failure = new Error('private tenant name');
  try {
    let resume!: () => void;
    sleep.mockReturnValueOnce(new Promise<void>(resolve => { resume = resolve; }));
    for (let i = 0; i < 7; i++) query.mockRejectedValueOnce(failure);
    for (let i = 0; i < 6; i++) sleep.mockResolvedValueOnce(undefined);
    sleep.mockRejectedValue(new Error('Unexpected extra migration retry'));
    query.mockResolvedValueOnce({}).mockResolvedValueOnce({ rows: [{ ready: true }] });
    const boot = initializeDatabase();
    await vi.waitFor(() => expect(sleep).toHaveBeenCalledOnce());
    const live = await fetch(origin + '/live');
    expect(live.status).toBe(200);
    expect(await live.json()).toEqual({ status: 'alive' });
    for (const [path, method] of [['/health','GET'], ['/api/guestbook','POST'], ['/api/admin/stats','GET']]) {
      const response = await fetch(origin + path, { method });
      expect(response.status).toBe(503);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.text()).not.toContain(failure.message);
    }
    expect(query).toHaveBeenCalledOnce();
    resume();
    await boot;
    expect(sleep.mock.calls.flat()).toEqual([2000, 4000, 8000, 16000, 32000, 60000, 60000]);
    expect(JSON.stringify(logs.mock.calls)).not.toContain(failure.message);
    expect(query.mock.calls[0][0].text).toContain('CREATE TABLE IF NOT EXISTS guestbook');

    query.mockRejectedValueOnce(failure)
      .mockResolvedValueOnce({ rows: [{ready:false}] })
      .mockResolvedValueOnce({ rows: [{ready:true}] });
    for (const status of [503, 503, 200]) {
      const res = await fetch(origin + '/health');
      expect(res.status).toBe(status);
      expect(await res.json()).toEqual(status === 200 ? { status:'ok', guestbook:true } : { status:'error' });
    }
    expect((await fetch(origin + '/api/admin/stats')).status).toBe(401);
  } finally {
    logs.mockRestore();
    server.close();
    vi.unstubAllEnvs();
  }
});
