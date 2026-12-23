import { readDatabaseEnv } from '../config/env.js';
import { connectDatabase } from './connect.js';

export async function initializeIndexes(db) {
  await db.models.ImportReceipt.createCollection();
  for (const model of Object.values(db.models)) {
    await model.createIndexes();
  }
}

async function run() {
  let config;
  try {
    config = readDatabaseEnv();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }

  try {
    const db = await connectDatabase(config);
    try {
      await initializeIndexes(db);
    } finally {
      await db.close();
    }
    console.log('MongoDB indexes ready');
  } catch {
    console.error('MongoDB index initialization failed');
    process.exitCode = 1;
  }
}

if (import.meta.main) await run();
