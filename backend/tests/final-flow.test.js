import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { Writable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';
import sinon from 'sinon';
import { io } from 'socket.io-client';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createLogger } from '../src/config/logger.js';
import { initializeIndexes } from '../src/db/init-indexes.js';
import { createRealtime } from '../src/realtime/socket.js';
import { startTestDatabase } from './helpers/test-db.js';

const origin = 'http://localhost:5173';
const credentials = { password: 'A disposable test credential' };
const contentJson = {
  type: 'doc', content: [{ type: 'paragraph', content: [{
    type: 'text', text: 'An [exact] label', marks: [{ type: 'bold' }],
  }] }],
};

describe('Final notes workflow', function () {
  let fixture;
  let server;
  let realtime;
  let base;
  let publish;
  const sockets = [];

  before(async function () {
    this.timeout(180_000);
    fixture = await startTestDatabase();
    await initializeIndexes(fixture.db);
    const logger = createLogger(new Writable({ write(_chunk, _encoding, next) { next(); } }));
    const authConfig = { NODE_ENV: 'test', APP_ORIGIN: origin, SESSION_TTL_MINUTES: 60 };
    realtime = createRealtime(fixture.db, authConfig, logger);
    publish = sinon.spy(realtime.notify);
    server = createServer(createApp({ db: fixture.db, authConfig, logger, realtime: { ...realtime, notify: publish } }));
    realtime.attach(server);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port;
  });

  after(async function () {
    this.timeout(30_000);
    sockets.forEach((socket) => socket.disconnect());
    realtime?.close();
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    await fixture?.close();
  });

  async function account(email) {
    const agent = request.agent(server);
    const body = { ...credentials, email };
    await agent.post('/api/auth/register').set('Origin', origin).send(body).expect(201);
    const login = await agent.post('/api/auth/login').set('Origin', origin).send(body).expect(200);
    return {
      agent,
      headers: { Origin: origin, 'X-CSRF-Token': login.body.data.csrfToken },
      cookie: login.headers['set-cookie'][0].split(';')[0],
    };
  }

  function connect(cookie, requestOrigin = origin) {
    const socket = io(base, {
      transports: ['websocket'], reconnection: false, autoConnect: false,
      extraHeaders: { Origin: requestOrigin, Cookie: cookie },
    });
    sockets.push(socket);
    return socket;
  }

  it('combines literal search, owner filtering, and a validated backup round trip', async function () {
    this.timeout(8_000);
    const alice = await account('alice@example.test');
    const bob = await account('bob@example.test');
    const note = { title: 'Research notes', contentJson, status: 'archived' };
    await alice.agent.post('/api/notes').set(alice.headers).send(note).expect(201);
    await bob.agent.post('/api/notes').set(bob.headers).send({ ...note, title: 'Other account' }).expect(201);
    const matches = await alice.agent.get('/api/notes').query({ q: '[exact]', status: 'archived', limit: 1 }).expect(200);
    assert.deepEqual(matches.body.data.map(({ title }) => title), [note.title]);
    assert.equal(matches.body.pagination.hasMore, false);
    const empty = await alice.agent.get('/api/notes').query({ q: '.*', status: 'archived' }).expect(200);
    assert.deepEqual(empty.body.data, []);

    const backup = (await alice.agent.get('/api/notes/export').expect(200)).body.data;
    assert.deepEqual(backup, { version: 1, notes: [note] });
    await bob.agent.post('/api/notes/import').set(bob.headers)
      .send({ version: 1, notes: [note, { ...note, status: 'invalid' }] }).expect(400);
    const before = await bob.agent.get('/api/notes').expect(200);
    assert.equal(before.body.data.length, 1);
    await bob.agent.post('/api/notes/import').set(bob.headers).send(backup).expect(201, { data: { count: 1 } });
    const exported = await bob.agent.get('/api/notes/export').expect(200);
    assert.deepEqual(exported.body.data.notes.find(({ title }) => title === note.title), note);
    await bob.agent.post('/api/notes/import').set(bob.headers)
      .send({ version: 1, notes: [], extra: 'x'.repeat(1024 * 1024) }).expect(413);
  });

  it('notifies the owner’s tabs and disconnects the revoked session', async function () {
    this.timeout(8_000);
    const alice = await account('alice-live@example.test');
    const bob = await account('bob-live@example.test');
    const ownerSockets = [connect(alice.cookie), connect(alice.cookie)];
    const foreignSocket = connect(bob.cookie);
    const disallowed = connect(alice.cookie, 'https://other.example');
    const unauthenticated = connect('');
    const ready = [once(disallowed, 'connect_error'), once(unauthenticated, 'connect_error')];
    for (const socket of [...ownerSockets, foreignSocket]) ready.push(once(socket, 'notes:ready'));
    sockets.forEach((socket) => socket.connect());
    await Promise.all(ready);

    const foreignEvents = sinon.spy();
    foreignSocket.on('notes:changed', foreignEvents);
    const updates = ownerSockets.map((socket) => once(socket, 'notes:changed'));
    const created = await alice.agent.post('/api/notes').set(alice.headers)
      .send({ title: 'Live note', contentJson }).expect(201);
    const expected = { action: 'create', id: created.body.data.id, version: 0 };
    assert.deepEqual(await Promise.all(updates), [[expected], [expected]]);
    assert.deepEqual(publish.lastCall.args[1], expected);
    await delay(100);
    sinon.assert.notCalled(foreignEvents);

    const disconnected = ownerSockets.map((socket) => once(socket, 'disconnect'));
    await alice.agent.post('/api/auth/logout').set(alice.headers).expect(204);
    assert.deepEqual((await Promise.all(disconnected)).map(([reason]) => reason),
      ['io server disconnect', 'io server disconnect']);
    assert.equal(foreignSocket.connected, true);
  });
});
