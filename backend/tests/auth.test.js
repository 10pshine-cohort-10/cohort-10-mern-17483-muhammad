import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readAuthEnv, readEnv } from '../src/config/env.js';
import { createLogger } from '../src/config/logger.js';
import { initializeIndexes } from '../src/db/init-indexes.js';
import { startTestDatabase } from './helpers/test-db.js';

const config = { ...readEnv({ NODE_ENV: 'test' }), ...readAuthEnv({}) };
const origin = config.APP_ORIGIN;
const password = 'fixture-password-strong';
const silentLogger = () => createLogger(new Writable({ write(_chunk, _encoding, done) { done(); } }));

describe('Authentication endpoints', function () {
  let fixture;
  let app;
  const logs = [];

  before(async function () {
    this.timeout(180_000);
    fixture = await startTestDatabase();
    await initializeIndexes(fixture.db);
    const sink = new Writable({
      write(chunk, _encoding, done) {
        logs.push(chunk.toString());
        done();
      },
    });
    app = createApp({ db: fixture.db, authConfig: config, logger: createLogger(sink) });
  });

  after(async function () {
    this.timeout(30_000);
    await fixture?.close();
  });

  it('registers two users, normalizes email, and enforces uniqueness without exposing password hashes', async () => {
    const first = await request(app).post('/api/auth/register').set('Origin', origin)
      .send({ email: '  FIRST@Example.test  ', password, displayName: ' First ' }).expect(201);
    const second = await request(app).post('/api/auth/register').set('Origin', origin)
      .send({ email: 'second@example.test', password }).expect(201);
    assert.notEqual(first.body.data.user.id, second.body.data.user.id);
    assert.equal(first.body.data.user.email, 'first@example.test');
    assert.equal(first.body.data.user.displayName, 'First');
    assert.equal(first.body.data.user.passwordHash, undefined);
    const stored = await fixture.db.models.User.findById(first.body.data.user.id).select('+passwordHash');
    assert.match(stored.passwordHash, /^\$argon2id\$/);
    await request(app).post('/api/auth/register').set('Origin', origin)
      .send({ email: 'first@example.test', password }).expect(409)
      .expect(({ body }) => assert.equal(body.error.code, 'EMAIL_CONFLICT'));
  });

  it('uses generic login failures and logs no submitted credentials or authentication tokens', async () => {
    const email = 'login-redaction@example.test';
    await request(app).post('/api/auth/register').set('Origin', origin).send({ email, password }).expect(201);
    const incorrect = { email, password: 'wrong-test-password' };
    const missing = { ...incorrect, email: 'missing@example.test' };
    const wrongPassword = await request(app).post('/api/auth/login').set('Origin', origin).send(incorrect).expect(401);
    const wrongUser = await request(app).post('/api/auth/login').set('Origin', origin).send(missing).expect(401);
    assert.equal(wrongPassword.body.error.code, 'INVALID_CREDENTIALS');
    assert.equal(wrongPassword.body.error.message, wrongUser.body.error.message);
    assert.equal(wrongPassword.body.error.requestId, wrongPassword.headers['x-request-id']);
    assert.equal(wrongPassword.headers['set-cookie'], undefined);

    const result = await request(app).post('/api/auth/login').set('Origin', origin)
      .send({ email, password }).expect(200).expect('Cache-Control', 'no-store');
    const cookie = result.headers['set-cookie'][0].split(';')[0];
    const cookieValue = cookie.split('=')[1];
    assert.equal(result.body.data.user.passwordHash, undefined);
    assert.equal(result.body.data.token, undefined);
    await request(app).get('/api/auth/me').set('Cookie', cookie).expect(200);
    const output = logs.join('');
    for (const value of [password, incorrect.password, missing.email, email,
      cookieValue, result.body.data.csrfToken]) {
      assert.ok(!output.includes(value), 'authentication input or token appeared in logs');
    }
    assert.ok(output.includes('"event":"auth.login"'));
  });

  it('rejects missing and foreign origins on auth writes and validates input', async () => {
    await request(app).post('/api/auth/register').send({}).expect(403);
    await request(app).post('/api/auth/login').set('Origin', 'https://elsewhere.example').send({}).expect(403);
    await request(app).post('/api/auth/register').set('Origin', origin)
      .send({ email: 'invalid', password: 'short' }).expect(400)
      .expect(({ body }) => assert.equal(body.error.code, 'INVALID_AUTH_INPUT'));
  });

  it('rate-limits repeated credential requests with a structured error', async () => {
    const limitedApp = createApp({ db: fixture.db, authConfig: config, logger: silentLogger() });
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await request(limitedApp).post('/api/auth/login').set('Origin', origin).send({}).expect(400);
    }
    await request(limitedApp).post('/api/auth/login').set('Origin', origin).send({}).expect(429)
      .expect(({ body, headers }) => {
        assert.equal(body.error.code, 'AUTH_RATE_LIMIT');
        assert.ok(Number(headers['retry-after']) > 0);
      });
  });
});
