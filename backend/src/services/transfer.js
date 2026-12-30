import { createHash } from 'node:crypto';
import { runTransaction } from '../db/transaction.js';
import { insertImportedNotes, listExportNotes } from '../repositories/note.js';
import { AppError } from '../utils/errors.js';
import { readNoteInput, requireEditableNoteSize } from '../validators/note.js';

const maxNotes = 100;
const maxBytes = 1024 * 1024;

function readBackupNote(note) {
  const fields = readNoteInput(note);
  requireEditableNoteSize(fields);
  return fields;
}

export async function exportNotes(db, userId) {
  const notes = await listExportNotes(db, userId, maxNotes + 1);
  const archive = { version: 1, notes };
  if (notes.length > maxNotes || Buffer.byteLength(JSON.stringify(archive)) > maxBytes) {
    throw new AppError(413, 'EXPORT_TOO_LARGE', 'This account exceeds the backup limit of 100 notes or 1 MiB.');
  }
  try {
    notes.forEach(readBackupNote);
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    throw new AppError(409, 'BACKUP_NOTE_INVALID', 'At least one saved note cannot be restored. Correct its content before exporting.');
  }
  return archive;
}

function repeatImport(receipt, fingerprint) {
  if (receipt.fingerprint !== fingerprint) {
    throw new AppError(409, 'IMPORT_KEY_CONFLICT', 'This import key has already been used for a different backup.');
  }
  return { count: receipt.count, inserted: false };
}

export async function importNotes(db, userId, archive, key) {
  if (!archive || typeof archive !== 'object' || Array.isArray(archive)
    || Object.keys(archive).some((key) => key !== 'version' && key !== 'notes')
    || archive.version !== 1 || !Array.isArray(archive.notes) || archive.notes.length > maxNotes) {
    throw new AppError(400, 'INVALID_ARCHIVE', 'Choose a version 1 backup with at most 100 notes.');
  }
  const notes = archive.notes.map(readBackupNote);
  if (key === undefined) {
    if (notes.length) await runTransaction(db, (session) => insertImportedNotes(db, userId, notes, session));
    return { count: notes.length, inserted: notes.length > 0 };
  }
  if (!/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(key)) {
    throw new AppError(400, 'INVALID_IMPORT_KEY', 'Supply a valid import key.');
  }

  const receiptId = `${userId}:${key.toLowerCase()}`;
  const fingerprint = createHash('sha256').update(JSON.stringify(notes)).digest('hex');
  const { ImportReceipt } = db.models;
  try {
    return await runTransaction(db, async (session) => {
      const saved = await ImportReceipt.findById(receiptId).session(session).lean();
      if (saved) return repeatImport(saved, fingerprint);
      await ImportReceipt.create([{ _id: receiptId, fingerprint, count: notes.length }], { session });
      if (notes.length) await insertImportedNotes(db, userId, notes, session);
      return { count: notes.length, inserted: notes.length > 0 };
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const saved = await ImportReceipt.findById(receiptId).lean();
    if (!saved) throw error;
    return repeatImport(saved, fingerprint);
  }
}
