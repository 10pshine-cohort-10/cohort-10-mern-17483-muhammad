import express from 'express';
import { mongo } from 'mongoose';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLogger, requestLogger } from './config/logger.js';
import { handleError, notFound } from './middleware/error.js';
import { securityHeaders } from './middleware/security.js';
import { createAuthRouter } from './routes/auth.js';
import { health } from './routes/health.js';
import { createNotesRouter } from './routes/notes.js';
import { noteBodyLimit } from './validators/note.js';

const frontend = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));

function databaseUnavailable(res) {
  return res.set('Cache-Control', 'no-store').status(503).json({
    error: {
      code: 'SERVICE_UNAVAILABLE',
      message: 'Service is temporarily unavailable.',
      requestId: res.getHeader('X-Request-Id'),
    },
  });
}

export function createApp({ db, authConfig, realtime, logger = createLogger(), isReady = () => true } = {}) {
  const app = express();
  const production = authConfig?.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', authConfig?.TRUST_PROXY?.length ? authConfig.TRUST_PROXY : false);
  app.use(requestLogger(logger));
  app.use(securityHeaders(production && authConfig.APP_ORIGIN));
  app.get('/api/health', (req, res) => isReady() ? health(req, res) : databaseUnavailable(res));
  app.post('/api/notes/import', express.json({ limit: '1mb', inflate: false }));
  app.use('/api', express.json({ limit: noteBodyLimit, inflate: false }));
  if (db) {
    const databaseRoutes = ['/api/auth', '/api/notes'];
    app.use(databaseRoutes, (_req, res, next) => isReady() ? next() : databaseUnavailable(res));
    app.use('/api/auth', createAuthRouter(db, authConfig, realtime?.disconnectSession));
    app.use('/api/notes', createNotesRouter(db, authConfig, realtime?.notify));
    app.use(databaseRoutes, (error, _req, res, next) => {
      const connectionError = error instanceof mongo.MongoNetworkError
        || error instanceof mongo.MongoServerSelectionError
        || error instanceof mongo.MongoNotConnectedError;
      if (!res.headersSent && (connectionError || !isReady())) return databaseUnavailable(res);
      return next(error);
    });
  }
  app.use('/api', notFound);
  if (production) {
    app.use('/assets', express.static(join(frontend, 'assets'), {
      immutable: true,
      maxAge: '1y',
      index: false,
      redirect: false,
    }), notFound);
    app.get('/{*path}', (req, res, next) => {
      if (extname(req.path) || !req.accepts('html')) return next();
      res.sendFile('index.html', { root: frontend, headers: { 'Cache-Control': 'no-cache' } }, (error) => {
        if (error?.code === 'ENOENT') return next();
        if (error) next(error);
      });
    });
  }
  app.use(notFound);
  app.use(handleError);

  return app;
}
