import express from 'express';
import { createLogger, requestLogger } from './config/logger.js';
import { handleError, notFound } from './middleware/error.js';
import { health } from './routes/health.js';

export function createApp({ logger = createLogger(), isReady = () => true } = {}) {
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
  app.use(notFound);
  app.use(handleError);

  return app;
}
