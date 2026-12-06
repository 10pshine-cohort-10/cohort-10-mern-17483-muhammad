import { Writable } from 'node:stream';
import { expect } from 'chai';
import express from 'express';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readEnv } from '../src/config/env.js';
import { createLogger, requestLogger } from '../src/config/logger.js';
import { handleError } from '../src/middleware/error.js';

function captureLogs() {
  const lines = [];
  const stream = new Writable({
    write(chunk, _encoding, done) {
      lines.push(chunk.toString());
      done();
    },
  });
  return { lines, logger: createLogger(stream) };
}

describe('Backend foundation', () => {
  let app;
  let logs;

  beforeEach(() => {
    logs = captureLogs();
    app = createApp({ logger: logs.logger });
  });

  it('returns an uncached health response and logs the generated request ID', async () => {
    const response = await request(app).get('/api/health')
      .expect('Cache-Control', 'no-store')
      .expect('Content-Type', /json/)
      .expect(200, { data: { status: 'ok' } });

    const id = response.headers['x-request-id'];
    expect(id).to.match(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(response.headers).not.to.have.property('x-powered-by');
    const [entry] = logs.lines.map((line) => JSON.parse(line));
    expect(entry).to.include({ reqId: id, method: 'GET', route: '/api/health', statusCode: 200 });
    expect(entry.responseTime).to.be.a('number').and.be.at.least(0);
  });

  it('returns a structured 404 without including request inputs in logs', async () => {
    const response = await request(app).post('/api/path-secret?token=query-secret')
      .set('Authorization', 'Bearer authorization-secret')
      .set('Cookie', 'session=cookie-secret')
      .set('X-Request-Id', 'client-id-secret')
      .send({ password: 'body-secret' })
      .expect(404);

    const id = response.headers['x-request-id'];
    expect(id).to.be.a('string').and.not.equal('client-id-secret');
    expect(response.body).to.deep.equal({
      error: { code: 'NOT_FOUND', message: 'Route not found.', requestId: id },
    });
    expect(JSON.parse(logs.lines[0])).to.include({ reqId: id, route: null, statusCode: 404 });
    expect(logs.lines.join('')).not.to.include('secret');
  });

  it('returns a safe 400 for malformed JSON', async () => {
    const response = await request(app).post('/api/notes')
      .type('json')
      .send('{"password":"malformed-secret"')
      .expect(400);

    expect(response.body).to.deep.equal({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body must be valid JSON.',
        requestId: response.headers['x-request-id'],
      },
    });
    expect(logs.lines.join('')).not.to.include('malformed-secret');
  });

  it('returns a structured 413 for JSON beyond the size limit', async () => {
    const response = await request(app).post('/api/notes')
      .send({ content: 'a'.repeat(100 * 1024) })
      .expect(413);

    expect(response.body.error).to.include({
      code: 'PAYLOAD_TOO_LARGE', requestId: response.headers['x-request-id'],
    });
  });

  it('keeps unexpected error details out of responses and logs', async () => {
    const fixture = express();
    fixture.use(requestLogger(logs.logger));
    fixture.get('/failure', () => {
      throw new Error('mongodb+srv://user:private-value@cluster.example/');
    });
    fixture.use(handleError);

    const response = await request(fixture).get('/failure').expect(500);
    const id = response.headers['x-request-id'];
    expect(response.body).to.deep.equal({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.', requestId: id },
    });
    const [error, completion] = logs.lines.map((line) => JSON.parse(line));
    expect(error).to.include({ reqId: id, code: 'INTERNAL_ERROR', level: 50 });
    expect(completion).to.include({ reqId: id, statusCode: 500, level: 50 });
    expect(logs.lines.join('')).not.to.include('private-value');
  });

  it('parses the defaults and explicit environment values', () => {
    expect(readEnv({})).to.deep.equal({
      NODE_ENV: 'development', PORT: 3000, APP_ORIGIN: 'http://localhost:5173',
    });
    expect(readEnv({ NODE_ENV: 'production', PORT: '8080', APP_ORIGIN: 'https://notes.example' }))
      .to.deep.equal({ NODE_ENV: 'production', PORT: 8080, APP_ORIGIN: 'https://notes.example' });
  });

  it('rejects bad configuration without returning submitted values', () => {
    expect(() => readEnv({
      NODE_ENV: 'invalid', PORT: '65536', APP_ORIGIN: 'https://user:secret@notes.example/path',
    })).to.throw('Invalid environment variables (NODE_ENV, PORT, APP_ORIGIN)');
  });
});
