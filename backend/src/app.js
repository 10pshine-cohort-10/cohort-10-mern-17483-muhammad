import express from 'express';
import { createLogger, requestLogger } from './config/logger.js';
import { handleError, notFound } from './middleware/error.js';
import { createAuthRouter } from './routes/auth.js';
import { health } from './routes/health.js';
import { createNotesRouter } from './routes/notes.js';

export function createApp({ db, authConfig, logger = createLogger(), isReady = () => true } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(requestLogger(logger));
  app.get('/api/health', (req, res) => {
    if (isReady()) return health(req, res);

    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Service is temporarily unavailable.',
        requestId: res.getHeader('X-Request-Id'),
      },
    });
  });
  app.use('/api', express.json({ limit: '100kb', inflate: false }));
  if (db) {
    app.use('/api/auth', createAuthRouter(db, authConfig));
    app.use('/api/notes', createNotesRouter(db, authConfig));
  }
  app.use(notFound);
  app.use(handleError);

  return app;
}
