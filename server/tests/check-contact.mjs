import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';

// This test writes one letter. Only use the disposable local CI database.
test('a successful contact response corresponds to one stored letter', {timeout: 15000}, async () => {
  const db = new URL(process.env.DATABASE_URL);
  assert.ok(['localhost','127.0.0.1'].includes(db.hostname) && db.pathname === '/ci' && !db.search);
  const origin = 'https://ningye.ca';
  process.env.NODE_ENV = 'test';
  process.env.CORS_ORIGINS = origin;
  const {default: app, initializeDatabase} = await import('../dist/index.js');
  const {default: pool} = await import('../dist/db.js');
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const root = 'http://127.0.0.1:' + server.address().port;
    await initializeDatabase();
    const ready = await fetch(root + '/health', {headers:{origin}});
    assert.deepEqual(await ready.json(), {status:'ok', guestbook:true});
    const url = root + '/api/guestbook';
    const options = await fetch(url, {method:'OPTIONS', headers:{
      origin, 'access-control-request-method':'POST', 'access-control-request-headers':'content-type',
    }});
    assert.ok(options.ok);
    assert.equal(options.headers.get('access-control-allow-origin'), origin);
    const letter = {name:'CI', email:'test@example.org', message:'Contact check — ' + randomUUID()};
    const sent = await fetch(url, {
      method:'POST', headers:{origin, 'content-type':'application/json'}, body:JSON.stringify(letter),
    });
    assert.equal(sent.status, 201);
    assert.equal(sent.headers.get('access-control-allow-origin'), origin);
    assert.deepEqual(await sent.json(), {ok:true});
    const {rows} = await pool.query('SELECT name, email, message FROM guestbook WHERE message = $1', [letter.message]);
    assert.deepEqual(rows, [letter]);
  } finally {
    server.close();
    await pool.end();
  }
});
