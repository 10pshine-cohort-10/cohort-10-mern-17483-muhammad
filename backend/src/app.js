import express from 'express';
import { createLogger, requestLogger } from './config/logger.js';
import { handleError, notFound } from './middleware/error.js';
import { health } from './routes/health.js';

export function createApp({ logger = createLogger() } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(requestLogger(logger));
  app.get('/api/health', health);
  app.use('/api', express.json({ limit: '100kb', inflate: false }));
  app.use(notFound);
  app.use(handleError);

  return app;
}
