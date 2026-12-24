import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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
  let sockets;

  before(async function () {
    this.timeout(180_000);
    fixture = await startTestDatabase();
    await initializeIndexes(fixture.db);
  });

  beforeEach(async () => {
    sockets = [];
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

  afterEach(async () => {
    sockets?.forEach((socket) => socket.disconnect());
    realtime?.close();
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
  });

  after(async function () {
    this.timeout(30_000);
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

  function connect(cookie, requestOrigin = origin, csrfToken) {
    const socket = io(base, {
      transports: ['websocket'], reconnection: false, autoConnect: false,
      extraHeaders: { Origin: requestOrigin, Cookie: cookie },
      auth: { csrfToken },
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

  it('rejects notes reads when the shared cookie and the tab session differ', async function () {
    this.timeout(8_000);
    const first = await account('first-tab@example.test');
    const second = await account('second-tab@example.test');
    const created = await second.agent.post('/api/notes').set(second.headers)
      .send({ title: 'Second account', contentJson }).expect(201);
    for (const path of ['/api/notes', '/api/notes/export', '/api/notes/' + created.body.data.id]) {
      const response = await second.agent.get(path).set(first.headers).expect(403);
      assert.equal(response.body.error.code, 'INVALID_CSRF_TOKEN');
      assert.equal(response.body.data, undefined);
      await second.agent.get(path).set(second.headers).expect(200);
    }
    const staleTab = connect(second.cookie, origin, first.headers['X-CSRF-Token']);
    const refusal = once(staleTab, 'connect_error');
    staleTab.connect();
    const [error] = await refusal;
    assert.equal(error.data.code, 'INVALID_CSRF_TOKEN');
    staleTab.disconnect();
  });

  it('exports links that reimport successfully and rejects unsaveable documents', async function () {
    this.timeout(8_000);
    const { agent, headers } = await account('backup-links@example.test');
    const linkNote = (length) => ({
      title: 'Linked note',
      contentJson: { type: 'doc', content: [{ type: 'paragraph', content: [{
        type: 'text', text: 'Link', marks: [{ type: 'link', attrs: { href: 'https://example.test/' + 'é'.repeat(length) } }],
      }] }] },
    });
    const saved = await agent.post('/api/notes').set(headers).send(linkNote(337)).expect(201);
    await agent.post('/api/notes').set(headers).send(linkNote(338)).expect(400);
    const backup = (await agent.get('/api/notes/export').expect(200)).body.data;
    assert.equal(backup.notes[0].contentJson.content[0].content[0].marks[0].attrs.href.length, 2043);
    await agent.post('/api/notes/import').set(headers).send(backup).expect(201, { data: { count: 1 } });

    const oversized = {
      title: 'Oversized note',
      contentJson: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x'.repeat(102_400) }] }] },
    };
    const rejected = await agent.post('/api/notes/import').set(headers)
      .send({ version: 1, notes: [backup.notes[0], oversized] }).expect(413);
    assert.equal(rejected.body.error.code, 'NOTE_TOO_LARGE');
    const after = await agent.get('/api/notes').expect(200);
    assert.equal(after.body.data.length, 2);

    const legacy = linkNote(338).contentJson;
    const attrs = legacy.content[0].content[0].marks[0].attrs;
    attrs.href = new URL(attrs.href).href;
    await fixture.db.models.Note.updateOne({ _id: saved.body.data.id }, { $set: { contentJson: legacy } });
    const refused = await agent.get('/api/notes/export').expect(409);
    assert.equal(refused.body.error.code, 'BACKUP_NOTE_INVALID');
  });

  it('checks import authorization before parsing the archive', async function () {
    this.timeout(8_000);
    const visitor = request(server);
    const { agent, headers } = await account('import-auth@example.test');
    const sendInvalid = (client) => client.post('/api/notes/import').type('json').send('{');
    await sendInvalid(visitor).set('Origin', origin).expect(401);
    await sendInvalid(agent).set('Origin', 'https://invalid.example').expect(403);
    await sendInvalid(agent).set('Origin', origin).expect(403)
      .expect(({ body }) => assert.equal(body.error.code, 'INVALID_CSRF_TOKEN'));
    await sendInvalid(agent).set(headers).expect(400)
      .expect(({ body }) => assert.equal(body.error.code, 'INVALID_JSON'));
  });

  it('checks the normalized full note size on create and update', async function () {
    this.timeout(8_000);
    const { agent, headers } = await account('note-limits@example.test');
    const linkedContent = (count) => ({
      type: 'doc', content: [{ type: 'paragraph', content: Array.from({ length: count }, () => ({
        type: 'text', text: 'Reference', marks: [{ type: 'link', attrs: { href: 'https://example.test/' + 'é'.repeat(337) } }],
      })) }],
    });
    const large = { title: 'Expanded links', contentJson: linkedContent(50) };
    assert.ok(Buffer.byteLength(JSON.stringify(large)) < 100 * 1024);
    const rejected = ({ body }) => assert.equal(body.error.code, 'NOTE_TOO_LARGE');
    await agent.post('/api/notes').set(headers).send(large).expect(413).expect(rejected);
    assert.equal((await agent.get('/api/notes').expect(200)).body.data.length, 0);

    const belowLimit = { ...large, contentJson: linkedContent(47) };
    const created = await agent.post('/api/notes').set(headers).send(belowLimit).expect(201);
    const path = '/api/notes/' + created.body.data.id;
    await agent.patch(path).set(headers).send({ contentJson: large.contentJson, version: 0 }).expect(413).expect(rejected);
    const read = await agent.get(path).expect(200);
    assert.equal(read.body.data.version, 0);
    assert.equal(read.body.data.contentJson.content[0].content.length, 47);

    const text = { type: 'text', text: '' };
    const long = { title: 'A', contentJson: { type: 'doc', content: [{ type: 'paragraph', content: [text] }] } };
    const overhead = Buffer.byteLength(JSON.stringify({ ...long, status: 'archived', version: Number.MAX_SAFE_INTEGER - 1 }));
    text.text = 'x'.repeat(100 * 1024 - overhead - 32);
    await agent.patch(path).set(headers).send({ ...long, version: 0 }).expect(200);
    await agent.patch(path).set(headers).send({ title: 'T'.repeat(60), version: 1 }).expect(413).expect(rejected);
    const unchanged = await agent.get(path).expect(200);
    assert.equal(unchanged.body.data.title, long.title);
    assert.equal(unchanged.body.data.version, 1);
    await agent.patch(path).set(headers).send({ title: 'A shorter title', version: 1 }).expect(200);
  });

  it('replays a completed import without inserting another batch or notifying tabs again', async function () {
    this.timeout(8_000);
    const { agent, headers } = await account('retry-import@example.test');
    const key = randomUUID();
    const archive = { version: 1, notes: [{ title: 'Import once', contentJson }] };
    const retry = (data = archive) => agent.post('/api/notes/import').set(headers).set('Idempotency-Key', key).send(data);
    const notifications = publish.callCount;
    await Promise.all([retry().expect(201), retry().expect(201)]);
    await retry().expect(201, { data: { count: 1 } });
    const changed = await retry({ version: 1, notes: [] }).expect(409);
    assert.equal(changed.body.error.code, 'IMPORT_KEY_CONFLICT');
    assert.equal((await agent.get('/api/notes').expect(200)).body.data.length, 1);
    assert.equal(publish.callCount, notifications + 1);

    const other = await account('other-import@example.test');
    await other.agent.post('/api/notes/import').set(other.headers).set('Idempotency-Key', key).send(archive).expect(201);
    assert.equal((await other.agent.get('/api/notes').expect(200)).body.data.length, 1);
  });

  it('rolls back the receipt when note insertion fails and allows the import to retry', async function () {
    this.timeout(8_000);
    const { agent, headers } = await account('import-rollback@example.test');
    const key = randomUUID();
    const archive = { version: 1, notes: [{ title: 'Retry after rollback', contentJson }] };
    const retry = () => agent.post('/api/notes/import').set(headers).set('Idempotency-Key', key).send(archive);
    const receipts = await fixture.db.models.ImportReceipt.countDocuments();
    const notifications = publish.callCount;
    const insert = sinon.stub(fixture.db.models.Note, 'insertMany').rejects(new Error('Test insertion failure'));
    try {
      await retry().expect(500);
    } finally {
      insert.restore();
    }
    assert.equal(await fixture.db.models.ImportReceipt.countDocuments(), receipts);
    assert.equal((await agent.get('/api/notes').expect(200)).body.data.length, 0);
    assert.equal(publish.callCount, notifications);
    await retry().expect(201, { data: { count: 1 } });
    assert.equal(await fixture.db.models.ImportReceipt.countDocuments(), receipts + 1);
    assert.equal((await agent.get('/api/notes').expect(200)).body.data.length, 1);
    assert.equal(publish.callCount, notifications + 1);
  });

  it('notifies the owner’s tabs and disconnects the revoked session', async function () {
    this.timeout(8_000);
    const alice = await account('alice-live@example.test');
    const bob = await account('bob-live@example.test');
    const ownerSockets = Array.from({ length: 2 }, () => connect(alice.cookie, origin, alice.headers['X-CSRF-Token']));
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
