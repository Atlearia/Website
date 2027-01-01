import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';

const query = vi.hoisted(() => vi.fn());
vi.mock('./db.js', () => ({default: { query }}));

const key = randomUUID();
let server: Server;
let origin: string;
beforeAll(async () => {
  vi.stubEnv('IP_HASH_KEY', randomUUID());
  vi.stubEnv('ADMIN_KEY', key);
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost/mock');
  const {default: app, initializeDatabase} = await import('./index.js');
  query.mockResolvedValueOnce({}).mockResolvedValueOnce({rows:[{ready:true}]});
  await initializeDatabase();
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
});
beforeEach(() => query.mockReset());
afterAll(() => {
  server?.close();
  vi.unstubAllEnvs();
});

function post(path: string, data: unknown, headers = {}) {
  return fetch(origin + '/api/' + path, {
    method: 'POST', headers: {'Content-Type':'application/json', ...headers},
    body: typeof data === 'string' ? data : JSON.stringify(data),
  });
}

it('keeps all admin reads private, including when a key is unconfigured', async () => {
  for (const path of ['admin/stats', 'guestbook', 'visitor-log']) {
    const res = await fetch(origin + '/api/' + path);
    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toBe('no-store');
  }
  vi.stubEnv('ADMIN_KEY', '');
  const unavailable = await fetch(origin + '/api/admin/stats');
  vi.stubEnv('ADMIN_KEY', key);
  expect(unavailable.status).toBe(503);
  expect(query).not.toHaveBeenCalled();
});

it('rejects malformed or oversized JSON without reflecting request details', async () => {
  const malformed = await post('guestbook', '{"message":"draft"');
  expect(malformed.status).toBe(400);
  expect(await malformed.json()).toEqual({error:'Invalid request.'});
  expect((await post('guestbook', {message:'x'.repeat(17000)})).status).toBe(413);
  expect(query).not.toHaveBeenCalled();
});

it('retains the letter without a user agent, raw IP or referrer', async () => {
  expect((await post('guestbook', {name:'Sam', message:'Hello 🌱'}, {Referer:'https://example.test/'})).status).toBe(201);
  expect(query.mock.calls[0][1]).toEqual(['Sam', null, 'Hello 🌱', expect.stringMatching(/^[a-f0-9]{64}$/)]);
});

it('honors tracking preferences and only records a coarse count from older clients', async () => {
  const legacy = {deviceType:'desktop', gpuRenderer:'unused', batteryLevel:0.4};
  for (const header of ['DNT', 'Sec-GPC']) {
    expect((await post('visitor-log', legacy, {[header]:'1'})).status).toBe(204);
  }
  expect(query).not.toHaveBeenCalled();
  expect((await post('visitor-log', legacy)).status).toBe(201);
  expect(query.mock.calls[0][1]).toEqual([expect.stringMatching(/^[a-f0-9]{64}$/), 'desktop']);
});

it('matches letters by the full hash and only returns the abbreviated display value', async () => {
  const prefix = 'a'.repeat(12);
  const hashes = [prefix + '1'.repeat(52), prefix + '2'.repeat(52)];
  query.mockResolvedValueOnce({rows:hashes.map(ip_hash => ({ip_hash}))})
    .mockResolvedValueOnce({rows:[{total:2}]})
    .mockResolvedValueOnce({rows:[{ip_hash:hashes[1], id:1, message:'Hello'}]});
  const res = await fetch(origin + '/api/visitor-log', {headers:{Authorization:'Bearer ' + key}});
  expect(res.status).toBe(200);
  const {visitors} = await res.json();
  expect(visitors[0].messages).toEqual([]);
  expect(visitors[1].messages[0].message).toBe('Hello');
  expect(visitors[1].ipHash).toBe(prefix);
});

it('issues private session IDs and refuses expired sessions or inconsistent counts', async () => {
  query.mockResolvedValueOnce({rowCount:1});
  const start = await post('session/start', {userId:randomUUID()});
  expect(start.status).toBe(201);
  const {sessionId} = await start.json();
  expect(sessionId).toBe(query.mock.calls[0][1][2]);
  expect(sessionId).toMatch(/^[a-f0-9-]{36}$/);
  expect((await post('session/update', {sessionId:1})).status).toBe(400);
  expect((await post('session/end', {sessionId, correct:2, attempts:1})).status).toBe(400);
  expect(query).toHaveBeenCalledTimes(1);
  query.mockResolvedValueOnce({rowCount:1}).mockResolvedValueOnce({rowCount:0});
  expect((await post('session/end', {sessionId, attempts:2, correct:1})).status).toBe(200);
  expect(query.mock.calls[1][0]).toContain('WHERE write_token = $1 AND ended_at IS NULL');
  expect((await post('session/update', {sessionId})).status).toBe(404);
});
