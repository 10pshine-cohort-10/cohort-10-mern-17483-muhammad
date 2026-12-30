import { randomUUID } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { connectDatabase } from '../../src/db/connect.js';

export async function startTestDatabase() {
  const replica = await MongoMemoryReplSet.create({
    binary: { version: '8.0.17' },
    instanceOpts: [{ ip: '127.0.0.1' }],
    replSet: { count: 1, storageEngine: 'wiredTiger', ip: '127.0.0.1' },
  });
  const [member] = replica.servers;
  try {
    const databaseConfig = {
      MONGODB_URI: replica.getUri(),
      MONGODB_DB: `notes_test_${randomUUID().replaceAll('-', '')}`,
    };
    const db = await connectDatabase(databaseConfig);
    return {
      db,
      databaseConfig,
      stopMembers: () => member.stop({ doCleanup: false, force: false }),
      restartMembers: () => member.start(true),
      async close() {
        try {
          await db.destroy();
        } finally {
          await replica.stop();
        }
      },
    };
  } catch (error) {
    await replica.stop();
    throw error;
  }
}
