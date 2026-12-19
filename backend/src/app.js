import express from 'express';
import { mongo } from 'mongoose';
import { createLogger, requestLogger } from './config/logger.js';
import { handleError, notFound } from './middleware/error.js';
import { createAuthRouter } from './routes/auth.js';
import { health } from './routes/health.js';
import { createNotesRouter } from './routes/notes.js';

function databaseUnavailable(res) {
  return res.set('Cache-Control', 'no-store').status(503).json({
    error: {
      code: 'SERVICE_UNAVAILABLE',
      message: 'Service is temporarily unavailable.',
      requestId: res.getHeader('X-Request-Id'),
    },
  });
}

export function createApp({ db, authConfig, logger = createLogger(), isReady = () => true } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(requestLogger(logger));
  app.get('/api/health', (req, res) => isReady() ? health(req, res) : databaseUnavailable(res));
  app.use('/api', express.json({ limit: '100kb', inflate: false }));
  if (db) {
    const databaseRoutes = ['/api/auth', '/api/notes'];
    app.use(databaseRoutes, (_req, res, next) => isReady() ? next() : databaseUnavailable(res));
    app.use('/api/auth', createAuthRouter(db, authConfig));
    app.use('/api/notes', createNotesRouter(db, authConfig));
    app.use(databaseRoutes, (error, _req, res, next) => {
      const connectionError = error instanceof mongo.MongoNetworkError
        || error instanceof mongo.MongoServerSelectionError
        || error instanceof mongo.MongoNotConnectedError;
      if (!res.headersSent && (connectionError || !isReady())) return databaseUnavailable(res);
      return next(error);
    });
  }
  app.use(notFound);
  app.use(handleError);

  return app;
}
