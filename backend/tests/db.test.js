import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { promisify } from 'node:util';
import { Writable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';
import { Types } from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readDatabaseEnv } from '../src/config/env.js';
import { createLogger } from '../src/config/logger.js';
import { initializeIndexes } from '../src/db/init-indexes.js';
import { runTransaction } from '../src/db/transaction.js';
import { createNote, deleteNote, findNote, updateNote } from '../src/repositories/note.js';
import { createSession, findActiveSession, revokeSession } from '../src/repositories/session.js';
import { createUser, findUserForAuthentication } from '../src/repositories/user.js';
import { startTestDatabase } from './helpers/test-db.js';

const runProcess = promisify(execFile);
const noteData = { title: 'Fixture note', contentJson: { type: 'doc', content: [] } };

async function waitForHealth(api, url, status) {
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    assert.equal(api.exitCode, null, 'API exited before reporting readiness');
    const response = await fetch(url, { signal: AbortSignal.timeout(1000) }).catch(() => null);
    if (response?.status === status) return response.json();
    await response?.body?.cancel();
    await delay(200);
  }
  assert.fail(`API did not report HTTP ${status} before the readiness deadline`);
}

describe('MongoDB replica-set data layer', function () {
  let fixture;
  let db;
  let owner;
  let otherUser;

  before(async function () {
    this.timeout(180_000);
    fixture = await startTestDatabase();
    db = fixture.db;
    await initializeIndexes(db);
    await initializeIndexes(db);
    owner = await createUser(db, { email: 'Owner@Example.test ', passwordHash: 'hash-one' });
    otherUser = await createUser(db, { email: 'other@example.test', passwordHash: 'hash-two' });
  });

  after(async function () {
    this.timeout(30_000);
    await fixture?.close();
  });

  it('creates the declared indexes and writes normalized emails with unique enforcement', async () => {
    const userIndexes = await db.models.User.listIndexes();
    const sessionIndexes = await db.models.Session.listIndexes();
    const noteIndexes = await db.models.Note.listIndexes();
    assert.equal(userIndexes.find(({ key }) => key.email === 1).unique, true);
    assert.equal(sessionIndexes.find(({ key }) => key.tokenHash === 1).unique, true);
    assert.equal(sessionIndexes.find(({ key }) => key.expiresAt === 1).expireAfterSeconds, 0);
    assert.ok(sessionIndexes.some(({ key }) => key.userId === 1));
    assert.deepEqual(noteIndexes.find(({ key }) => key.updatedAt === -1 && key.status === 1).key,
      { userId: 1, status: 1, updatedAt: -1, _id: -1 });
    assert.deepEqual(noteIndexes.find(({ key }) => key.updatedAt === -1 && !key.status).key,
      { userId: 1, updatedAt: -1, _id: -1 });
    assert.equal(owner.email, 'owner@example.test');
    assert.equal(owner.passwordHash, undefined);
    assert.equal((await db.models.User.findById(owner._id).lean()).passwordHash, undefined);
    assert.equal((await findUserForAuthentication(db, ' OWNER@example.test ')).passwordHash, 'hash-one');
    await assert.rejects(createUser(db, { email: 'OWNER@example.test', passwordHash: 'duplicate' }),
      { code: 'EMAIL_CONFLICT' });
  });

  it('enforces token uniqueness and excludes expired or revoked sessions from lookup', async () => {
    const active = {
      userId: owner._id, tokenHash: 'active-hash', csrfToken: 'fixture-csrf',
      expiresAt: new Date(Date.now() + 60_000),
    };
    await createSession(db, active);
    await assert.rejects(createSession(db, active), { code: 11000 });
    const stored = await findActiveSession(db, active.tokenHash);
    assert.equal(stored.csrfToken, active.csrfToken);
    assert.equal(stored.tokenHash, undefined);
    await createSession(db, { ...active, tokenHash: 'expired-hash', expiresAt: new Date() });
    assert.equal(await findActiveSession(db, 'expired-hash'), null);
    assert.equal((await revokeSession(db, active.tokenHash)).deletedCount, 1);
    assert.equal(await findActiveSession(db, active.tokenHash), null);
    await assert.rejects(createSession(db, { ...active, userId: new Types.ObjectId() }), /owner does not exist/);
  });

  it('scopes note reads, updates, and deletes to the owner and validates IDs and versions', async () => {
    const note = await createNote(db, owner._id, { ...noteData, userId: otherUser._id });
    assert.deepEqual(note.userId, owner._id);
    assert.throws(() => findNote(db, owner._id, { $ne: null }), /Invalid note ID/);
    assert.throws(() => deleteNote(db, { $ne: null }, note._id), /Invalid user ID/);
    assert.equal(await findNote(db, otherUser._id, note._id), null);
    assert.deepEqual(await updateNote(db, otherUser._id, note._id, 0, { title: 'Outside owner' }),
      { status: 'not_found' });
    assert.equal((await deleteNote(db, otherUser._id, note._id)).deletedCount, 0);
    assert.equal((await findNote(db, owner._id, note._id)).title, noteData.title);
    await assert.rejects(updateNote(db, owner._id, note._id, 0, { status: 'other' }), { name: 'ValidationError' });
    const change = await updateNote(db, owner._id, note._id, 0, { title: 'Updated', userId: otherUser._id });
    assert.equal(change.status, 'updated');
    assert.equal(change.note.version, 1);
    assert.deepEqual(change.note.userId, owner._id);
    assert.deepEqual(await updateNote(db, owner._id, note._id, 0, { title: 'Stale' }), { status: 'conflict' });
    assert.equal((await deleteNote(db, owner._id, note._id)).deletedCount, 1);
    await assert.rejects(createNote(db, new Types.ObjectId(), noteData), /owner does not exist/);
    await assert.rejects(createNote(db, owner._id, { ...noteData, contentJson: [] }), { name: 'ValidationError' });
  });

  it('propagates the transaction session and rolls back an interrupted write', async () => {
    let noteId;
    await assert.rejects(runTransaction(db, async (session) => {
      const note = await createNote(db, owner._id, noteData, session);
      noteId = note._id;
      assert.ok(await findNote(db, owner._id, noteId, session));
      assert.equal(await findNote(db, owner._id, noteId), null);
      throw new Error('Fixture rollback');
    }), /Fixture rollback/);
    assert.equal(await findNote(db, owner._id, noteId), null);
    const committedId = await runTransaction(db, async (session) =>
      (await createNote(db, owner._id, noteData, session))._id);
    assert.ok(await findNote(db, owner._id, committedId));
  });

  it('reports live database loss and recovery through the production server', async function () {
    this.timeout(90_000);
    const probe = createServer().listen(0, '127.0.0.1');
    await once(probe, 'listening');
    const { port } = probe.address();
    await new Promise((resolve) => probe.close(resolve));

    const api = spawn(process.execPath, ['src/server.js'], {
      env: { ...process.env, ...fixture.databaseConfig, NODE_ENV: 'test', PORT: String(port) },
      stdio: 'ignore',
      windowsHide: true,
    });
    const closed = new Promise((resolve) => api.once('close', resolve));
    const apiUrl = `http://127.0.0.1:${port}/api`;
    const url = `${apiUrl}/health`;
    try {
      await once(api, 'spawn');
      assert.equal((await waitForHealth(api, url, 200)).data.status, 'ok');
      await fixture.stopMembers();
      assert.equal((await waitForHealth(api, url, 503)).error.code, 'SERVICE_UNAVAILABLE');
      for (const path of ['/auth/me', '/notes']) {
        const response = await fetch(apiUrl + path, { signal: AbortSignal.timeout(1000) });
        assert.equal(response.status, 503);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        const { error } = await response.json();
        assert.equal(error.code, 'SERVICE_UNAVAILABLE');
        assert.equal(error.requestId, response.headers.get('x-request-id'));
      }
      await fixture.restartMembers();
      assert.equal((await waitForHealth(api, url, 200)).data.status, 'ok');
      const recovered = await fetch(apiUrl + '/notes', { signal: AbortSignal.timeout(1000) });
      assert.equal(recovered.status, 401);
      assert.equal((await recovered.json()).error.code, 'AUTHENTICATION_REQUIRED');
    } finally {
      api.kill();
      await closed;
    }
  });
});

describe('Database startup and readiness', () => {
  it('validates configuration without exposing submitted values', () => {
    assert.throws(() => readDatabaseEnv({ MONGODB_URI: 'invalid-secret', MONGODB_DB: 'bad/name' }),
      { message: 'Invalid environment variables (MONGODB_URI, MONGODB_DB)' });
  });

  it('exits on initial connection failure without starting HTTP or logging the URI', async function () {
    this.timeout(18_000);
    await assert.rejects(runProcess(process.execPath, ['src/server.js'], {
      env: { ...process.env, MONGODB_URI: 'mongodb://fixture:secret@127.0.0.1:1/', MONGODB_DB: 'notes_test' },
      timeout: 15_000,
    }), (error) => {
      assert.equal(error.code, 1);
      assert.match(error.stdout, /MongoDB connection failed/);
      assert.doesNotMatch(error.stdout + error.stderr, /fixture:secret|API listening/);
      return true;
    });
  });

  it('responds with HTTP 503 and the request ID while the database is unavailable', async () => {
    const logger = createLogger(new Writable({ write(_chunk, _encoding, done) { done(); } }));
    const response = await request(createApp({ isReady: () => false, logger }))
      .get('/api/health').expect('Cache-Control', 'no-store').expect(503);
    assert.equal(response.body.error.code, 'SERVICE_UNAVAILABLE');
    assert.equal(response.body.error.requestId, response.headers['x-request-id']);
  });
});
