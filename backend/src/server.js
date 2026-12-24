import { createServer } from 'node:http';
import { createApp } from './app.js';
import { readAuthEnv, readDatabaseEnv, readEnv } from './config/env.js';
import { createLogger } from './config/logger.js';
import { connectDatabase } from './db/connect.js';
import { verifySessionCleanup } from './services/session-cleanup.js';
import { createRealtime } from './realtime/socket.js';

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

  if (config.NODE_ENV === 'production') {
    try {
      await verifySessionCleanup(db);
    } catch {
      logger.fatal('Session expiry index verification failed. Run npm run db:indexes with the deployment database.');
      process.exitCode = 1;
      await closeDatabase();
      return;
    }
  }

  const { PORT: port } = config;
  let stopping = false;
  const realtime = createRealtime(db, authConfig, logger);
  const app = createApp({ db, authConfig, realtime, logger, isReady: () => !stopping && db.readyState === 1 });
  const server = createServer({ headersTimeout: 10_000, requestTimeout: 30_000 }, app);
  realtime.attach(server);
  server.listen(port);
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
      await db.destroy();
    } catch {
      logger.error('MongoDB shutdown failed');
      process.exitCode = 1;
    }
  }

  function shutdown(signal) {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, 'Stopping API');
    const deadline = setTimeout(() => {
      logger.error('Shutdown deadline exceeded');
      server.closeAllConnections();
      process.exit(1);
    }, 10_000);
    deadline.unref();
    server.close(async (error) => {
      if (error) {
        logger.error('HTTP server shutdown failed');
        process.exitCode = 1;
      }
      await closeDatabase();
      clearTimeout(deadline);
    });
    realtime.close();
  }

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

await start();
