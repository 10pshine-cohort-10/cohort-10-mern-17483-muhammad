import mongoose from 'mongoose';
import { noteSchema } from '../models/Note.js';
import { sessionSchema } from '../models/Session.js';
import { userSchema } from '../models/User.js';

export async function connectDatabase({ MONGODB_URI, MONGODB_DB }) {
  const db = mongoose.createConnection();
  try {
    await db.openUri(MONGODB_URI, {
      dbName: MONGODB_DB,
      serverSelectionTimeoutMS: 10_000,
      autoIndex: false,
      autoCreate: false,
      bufferCommands: false,
    });
    db.model('User', userSchema);
    db.model('Session', sessionSchema);
    db.model('Note', noteSchema);
    return db;
  } catch (error) {
    await db.destroy().catch(() => {});
    throw error;
  }
}
