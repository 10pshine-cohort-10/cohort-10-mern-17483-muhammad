import { createApp } from './app.js';
import { readEnv } from './config/env.js';
import { createLogger } from './config/logger.js';

const logger = createLogger();

function start() {
  let config;
  try {
    config = readEnv();
  } catch (error) {
    logger.fatal(error.message);
    process.exitCode = 1;
    return;
  }

  const { PORT: port } = config;
  const server = createApp({ logger }).listen(port);
  server.once('listening', () => {
    logger.info({ port }, 'API listening');
  });

  server.on('error', (error) => {
    const messages = {
      EACCES: 'Permission denied when binding HTTP port',
      EADDRINUSE: 'HTTP port is already in use',
    };
    logger.fatal({ port }, messages[error.code] ?? 'HTTP server failed');
    process.exitCode = 1;
  });

  function shutdown(signal) {
    logger.info({ signal }, 'Stopping API');
    server.close((error) => {
      if (error) {
        logger.error('HTTP server shutdown failed');
        process.exitCode = 1;
      }
    });
  }

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

start();
