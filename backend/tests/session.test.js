import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readAuthEnv, readEnv } from '../src/config/env.js';
import { initializeIndexes } from '../src/db/init-indexes.js';
import { createLogger } from '../src/config/logger.js';
import { hashSessionToken } from '../src/utils/session.js';
import { startTestDatabase } from './helpers/test-db.js';

const config = { ...readEnv({ NODE_ENV: 'test' }), ...readAuthEnv({ SESSION_TTL_MINUTES: '60' }) };
const credentials = { email: 'sessions@example.test', password: 'session-fixture-password' };
const logger = createLogger(new Writable({ write(_chunk, _encoding, done) { done(); } }));

function login(app, cookie) {
  const call = request(app).post('/api/auth/login').set('Origin', config.APP_ORIGIN).send(credentials);
  if (cookie) call.set('Cookie', cookie);
  return call.expect(200);
}

function cookieHeader(response) {
  return response.headers['set-cookie'][0].split(';')[0];
}

describe('Session lifecycle', function () {
  let fixture;
  let app;

  before(async function () {
    this.timeout(180_000);
    fixture = await startTestDatabase();
    await initializeIndexes(fixture.db);
    app = createApp({ db: fixture.db, authConfig: config, logger });
    await request(app).post('/api/auth/register').set('Origin', config.APP_ORIGIN)
      .send(credentials).expect(201);
  });

  after(async function () {
    this.timeout(30_000);
    await fixture?.close();
  });

  it('uses a secure host-only production cookie and stores only the session token hash', async () => {
    const production = createApp({ db: fixture.db, authConfig: { ...config, NODE_ENV: 'production' }, logger });
    const result = await login(production);
    const header = result.headers['set-cookie'][0];
    assert.match(header, /^__Host-notes_session=/);
    assert.match(header, /; Secure(?:;|$)/);
    assert.match(header, /; HttpOnly(?:;|$)/);
    assert.match(header, /; SameSite=Lax(?:;|$)/);
    assert.match(header, /; Path=\/(?:;|$)/);
    assert.doesNotMatch(header, /; Domain=/);
    const token = cookieHeader(result).split('=')[1];
    const record = await fixture.db.models.Session.findOne({ tokenHash: hashSessionToken(token) });
    assert.ok(record);
    assert.equal(await fixture.db.models.Session.findOne({ tokenHash: token }), null);
    assert.ok(record.expiresAt.getTime() > Date.now());
  });

  it('rotates a presented session on login and rejects the old cookie', async () => {
    const first = await login(app);
    const second = await login(app, cookieHeader(first));
    assert.notEqual(cookieHeader(first), cookieHeader(second));
    assert.notEqual(first.body.data.csrfToken, second.body.data.csrfToken);
    await request(app).get('/api/auth/me').set('Cookie', cookieHeader(first)).expect(401);
    await request(app).get('/api/auth/me').set('Cookie', cookieHeader(second)).expect(200)
      .expect(({ body }) => {
        assert.equal(body.data.user.email, credentials.email);
        assert.equal(body.data.csrfToken, second.body.data.csrfToken);
        assert.equal(body.data.user.passwordHash, undefined);
      });
  });

  it('rejects an expired session and does not require the TTL monitor to delete it first', async () => {
    const result = await login(app);
    const cookie = cookieHeader(result);
    const tokenHash = hashSessionToken(cookie.split('=')[1]);
    const update = await fixture.db.models.Session.updateOne({ tokenHash }, { expiresAt: new Date() });
    assert.equal(update.modifiedCount, 1);
    await request(app).get('/api/auth/me').set('Cookie', cookie).expect(401);
  });

  it('requires the allowed origin and CSRF token to revoke and clear a session', async () => {
    const result = await login(app);
    const cookie = cookieHeader(result);
    const logout = () => request(app).post('/api/auth/logout').set('Cookie', cookie);
    await logout().set('Origin', config.APP_ORIGIN).expect(403)
      .expect(({ body }) => assert.equal(body.error.code, 'INVALID_CSRF_TOKEN'));
    await logout().set('Origin', 'https://elsewhere.example')
      .set('X-CSRF-Token', result.body.data.csrfToken).expect(403);
    await request(app).get('/api/auth/me').set('Cookie', cookie).expect(200);
    const revoked = await logout().set('Origin', config.APP_ORIGIN)
      .set('X-CSRF-Token', result.body.data.csrfToken).expect(204);
    assert.match(revoked.headers['set-cookie'][0], /^notes_session=;/);
    await request(app).get('/api/auth/me').set('Cookie', cookie).expect(401);
    await request(app).get('/api/auth/me').expect(401);
  });

  it('revokes the session without a cookie change when the browser cannot coordinate cookie writes', async () => {
    const result = await login(app);
    const cookie = cookieHeader(result);
    const revoked = await request(app).post('/api/auth/logout?keepCookie=1')
      .set({ Cookie: cookie, Origin: config.APP_ORIGIN, 'X-CSRF-Token': result.body.data.csrfToken }).expect(204);
    assert.equal(revoked.headers['set-cookie'], undefined);
    await request(app).get('/api/auth/me').set('Cookie', cookie).expect(401);
  });
});
