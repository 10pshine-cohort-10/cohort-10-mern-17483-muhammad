import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readAuthEnv, readEnv } from '../src/config/env.js';
import { createLogger } from '../src/config/logger.js';
import { initializeIndexes } from '../src/db/init-indexes.js';
import { startTestDatabase } from './helpers/test-db.js';

const authConfig = { ...readEnv({ NODE_ENV: 'test' }), ...readAuthEnv({}) };
const origin = authConfig.APP_ORIGIN;
const document = (text) => ({ type: 'doc', content: [{
  type: 'paragraph', content: [{ type: 'text', text }],
}] });

function authenticated(call, session) {
  return call.set('Cookie', session.cookie);
}

function mutating(call, session) {
  return authenticated(call, session).set('Origin', origin).set('X-CSRF-Token', session.csrfToken);
}

describe('Private Notes API', function () {
  let fixture;
  let app;
  let owner;
  let outsider;
  const logs = [];
  const logger = createLogger(new Writable({
    write(chunk, _encoding, done) {
      logs.push(chunk.toString());
      done();
    },
  }));

  async function signIn(email) {
    const credentials = { email, password: 'private-notes-test-password' };
    await request(app).post('/api/auth/register').set('Origin', origin).send(credentials).expect(201);
    const response = await request(app).post('/api/auth/login').set('Origin', origin).send(credentials).expect(200);
    return { cookie: response.headers['set-cookie'][0].split(';')[0], csrfToken: response.body.data.csrfToken };
  }

  async function create(session, title, text = 'Private fixture note') {
    const response = await mutating(request(app).post('/api/notes'), session)
      .send({ title, contentJson: document(text) }).expect(201);
    return response.body.data;
  }

  before(async function () {
    this.timeout(180_000);
    fixture = await startTestDatabase();
    await initializeIndexes(fixture.db);
    app = createApp({ db: fixture.db, authConfig, logger });
    owner = await signIn('notes-owner@example.test');
    outsider = await signIn('notes-outsider@example.test');
  });

  after(async function () {
    this.timeout(30_000);
    await fixture?.close();
  });

  it('persists notes, checks edit versions, and removes a note', async () => {
    const note = await create(owner, 'Private fixture title');
    assert.equal(note.status, 'active');
    assert.equal(note.version, 0);
    const path = `/api/notes/${note.id}`;
    const freshApp = createApp({ db: fixture.db, authConfig, logger });
    await authenticated(request(freshApp).get(path), owner).expect(200).expect('Cache-Control', 'no-store')
      .expect(({ body }) => assert.deepEqual(body.data.contentJson, document('Private fixture note')));
    await mutating(request(app).patch(path), owner)
      .send({ version: 0, status: 'archived', contentJson: document('Updated fixture text') }).expect(200)
      .expect(({ body }) => {
        assert.equal(body.data.version, 1);
        assert.equal(body.data.status, 'archived');
      });
    const saved = await fixture.db.models.Note.findById(note.id).lean();
    assert.equal(saved.contentText, 'Updated fixture text');
    await mutating(request(app).patch(path), owner).send({ version: 0, title: 'Stale' }).expect(409)
      .expect(({ body }) => assert.equal(body.error.code, 'NOTE_VERSION_CONFLICT'));
    await mutating(request(app).delete(path), owner).expect(204);
    await authenticated(request(app).get(path), owner).expect(404);
    const audit = logs.join('');
    assert.ok(audit.includes('"event":"notes.update"'));
    for (const value of ['Private fixture title', 'Private fixture note', 'Updated fixture text']) {
      assert.ok(!audit.includes(value));
    }
  });

  it('returns the same 404 for foreign and missing notes and lists only the active account’s notes', async () => {
    const note = await create(owner, 'Owner only');
    const path = `/api/notes/${note.id}`;
    const foreign = await authenticated(request(app).get(path), outsider).expect(404);
    const missing = await authenticated(request(app).get('/api/notes/000000000000000000000000'), outsider).expect(404);
    assert.equal(foreign.body.error.code, missing.body.error.code);
    assert.equal(foreign.body.error.message, missing.body.error.message);
    await mutating(request(app).patch(path), outsider).send({ version: 0, title: 'Outside owner' }).expect(404);
    await mutating(request(app).delete(path), outsider).expect(404);
    await authenticated(request(app).get('/api/notes'), outsider).expect(200)
      .expect(({ body }) => assert.deepEqual(body.data, []));
    await authenticated(request(app).get(path), owner).expect(200);
    await mutating(request(app).delete(path), owner).expect(204);
  });

  it('paginates owner summaries and rejects invalid inputs, missing auth, and missing CSRF', async () => {
    const first = await create(owner, 'First page fixture');
    const second = await create(owner, 'Second page fixture');
    const pageOne = await authenticated(request(app).get('/api/notes?page=1&limit=1'), owner).expect(200);
    const pageTwo = await authenticated(request(app).get('/api/notes?page=2&limit=1'), owner).expect(200);
    assert.deepEqual(pageOne.body.pagination, { page: 1, limit: 1, hasMore: true });
    assert.deepEqual(pageTwo.body.pagination, { page: 2, limit: 1, hasMore: false });
    assert.deepEqual([pageOne.body.data[0].id, pageTwo.body.data[0].id], [second.id, first.id]);
    assert.equal(pageOne.body.data[0].contentJson, undefined);
    await authenticated(request(app).get('/api/notes?limit=51'), owner).expect(400);
    await authenticated(request(app).get('/api/notes/not-an-id'), owner).expect(400);
    await request(app).get('/api/notes').expect(401);
    await authenticated(request(app).post('/api/notes'), owner).set('Origin', origin).send({}).expect(403);
    await mutating(request(app).post('/api/notes'), owner).send({ title: 'Missing content' }).expect(400);
    await mutating(request(app).post('/api/notes'), owner)
      .send({ title: 'Invalid content', contentJson: { type: 'doc', content: [{ type: 'image' }] } }).expect(400);
    await mutating(request(app).post('/api/notes'), owner)
      .send({ title: 'Client owner', contentJson: document('Content'), userId: second.id }).expect(400);
  });
});
