import { runTransaction } from '../db/transaction.js';
import { insertImportedNotes, listExportNotes } from '../repositories/note.js';
import { AppError } from '../utils/errors.js';
import { readNoteInput } from '../validators/note.js';

const maxNotes = 100;
const maxBytes = 1024 * 1024;

export async function exportNotes(db, userId) {
  const notes = await listExportNotes(db, userId, maxNotes + 1);
  const archive = { version: 1, notes };
  if (notes.length > maxNotes || Buffer.byteLength(JSON.stringify(archive)) > maxBytes) {
    throw new AppError(413, 'EXPORT_TOO_LARGE', 'This account exceeds the backup limit of 100 notes or 1 MiB.');
  }
  return archive;
}

export async function importNotes(db, userId, archive) {
  if (!archive || typeof archive !== 'object' || Array.isArray(archive)
    || Object.keys(archive).some((key) => key !== 'version' && key !== 'notes')
    || archive.version !== 1 || !Array.isArray(archive.notes) || archive.notes.length > maxNotes) {
    throw new AppError(400, 'INVALID_ARCHIVE', 'Choose a version 1 backup with at most 100 notes.');
  }
  const notes = archive.notes.map((note) => readNoteInput(note));
  if (notes.length) await runTransaction(db, (session) => insertImportedNotes(db, userId, notes, session));
  return notes.length;
}
