import { createApp } from './app.js';
import { readAuthEnv, readDatabaseEnv, readEnv } from './config/env.js';
import { createLogger } from './config/logger.js';
import { connectDatabase } from './db/connect.js';

const logger = createLogger();

async function start() {
  let config;
  let databaseConfig;
  let authConfig;
  try {
    config = readEnv();
    databaseConfig = readDatabaseEnv();
    authConfig = { ...config, ...readAuthEnv() };
  } catch (error) {
    logger.fatal(error.message);
    process.exitCode = 1;
    return;
  }

  let db;
  try {
    db = await connectDatabase(databaseConfig);
  } catch {
    logger.fatal('MongoDB connection failed');
    process.exitCode = 1;
    return;
  }

  const { PORT: port } = config;
  const server = createApp({ db, authConfig, logger, isReady: () => db.readyState === 1 }).listen(port);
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
    void closeDatabase();
  });

  async function closeDatabase() {
    try {
      await db.close();
    } catch {
      logger.error('MongoDB shutdown failed');
      process.exitCode = 1;
    }
  }

  let stopping = false;
  function shutdown(signal) {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, 'Stopping API');
    server.close((error) => {
      if (error) {
        logger.error('HTTP server shutdown failed');
        process.exitCode = 1;
      }
      void closeDatabase();
    });
  }

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

await start();
