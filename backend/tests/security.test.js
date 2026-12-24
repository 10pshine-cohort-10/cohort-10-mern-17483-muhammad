import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readEnv } from '../src/config/env.js';
import { createLogger } from '../src/config/logger.js';
import { initializeIndexes } from '../src/db/init-indexes.js';
import { verifySessionCleanup } from '../src/services/session-cleanup.js';
import { startTestDatabase } from './helpers/test-db.js';

const production = { NODE_ENV: 'production', APP_ORIGIN: 'https://notes.example' };

describe('Production security', () => {
  it('sets production security headers on the API and fallback responses', async () => {
    const app = createApp({ authConfig: production });
    await request(app).get('/api/health')
      .expect('Content-Security-Policy', /script-src 'self'/)
      .expect('Strict-Transport-Security', 'max-age=15552000')
      .expect('X-Content-Type-Options', 'nosniff')
      .expect('X-Frame-Options', 'DENY')
      .expect(200);
    await request(app).get('/api/unknown').set('Accept', 'text/html')
      .expect('Content-Type', /json/)
      .expect('Content-Security-Policy', /frame-ancestors 'none'/)
      .expect(404);
    const { headers } = await request(createApp()).get('/api/health').expect(200);
    assert.equal(headers['strict-transport-security'], undefined);
  });

  it('requires HTTPS in production and trusts only explicitly configured proxy addresses', () => {
    assert.throws(() => readEnv({ NODE_ENV: 'production' }), /APP_ORIGIN/);
    assert.throws(() => readEnv({ ...production, TRUST_PROXY: 'true' }), /TRUST_PROXY/);
    assert.throws(() => readEnv({ ...production, TRUST_PROXY: '10.0.0.0/8' }), /TRUST_PROXY/);
    assert.equal(createApp().get('trust proxy'), false);

    const authConfig = readEnv({ ...production, TRUST_PROXY: '192.0.2.10, 2001:db8::1' });
    const trusts = createApp({ authConfig }).get('trust proxy fn');
    assert.equal(trusts('192.0.2.10'), true);
    assert.equal(trusts('2001:db8::1'), true);
    assert.equal(trusts('192.0.2.11'), false);
  });

  it('omits credential fields if they reach the structured logger', () => {
    let output = '';
    const stream = new Writable({
      write(chunk, _encoding, done) {
        output += chunk;
        done();
      },
    });
    createLogger(stream).info({
      event: 'test',
      password: 'password-fixture',
      csrfToken: 'csrf-fixture',
      req: { headers: { cookie: 'cookie-fixture' }, body: { password: 'body-fixture' } },
      res: { headers: { 'set-cookie': 'cookie-response-fixture' } },
    });
    assert.equal(JSON.parse(output).event, 'test');
    assert.doesNotMatch(output, /fixture/);
  });

  it('requires the expiry index that removes expired sessions', async function () {
    this.timeout(180_000);
    const fixture = await startTestDatabase();
    try {
      await fixture.db.models.Session.createCollection();
      await assert.rejects(verifySessionCleanup(fixture.db), /session expiry index is missing/);
      await initializeIndexes(fixture.db);
      await verifySessionCleanup(fixture.db);
    } finally {
      await fixture.close();
    }
  });
});
