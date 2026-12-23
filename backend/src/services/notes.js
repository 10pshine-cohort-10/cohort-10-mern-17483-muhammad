import { createNote, deleteNote, findNote, listNotes, updateNote } from '../repositories/note.js';
import { AppError } from '../utils/errors.js';

function notFound() {
  return new AppError(404, 'NOTE_NOT_FOUND', 'Note not found.');
}

function summary(note) {
  return {
    id: note._id,
    title: note.title,
    status: note.status,
    version: note.version,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

function detail(note) {
  return { ...summary(note), contentJson: note.contentJson };
}

export async function getNotes(db, userId, options) {
  const { page, limit } = options;
  const notes = await listNotes(db, userId, options);
  return {
    data: notes.slice(0, limit).map(summary),
    pagination: { page, limit, hasMore: notes.length > limit },
  };
}

export async function addNote(db, userId, fields) {
  return detail(await createNote(db, userId, fields));
}

export async function getNote(db, userId, id) {
  const note = await findNote(db, userId, id);
  if (!note) throw notFound();
  return detail(note);
}

export async function editNote(db, userId, id, { version, ...fields }) {
  const result = await updateNote(db, userId, id, version, fields);
  if (result.status === 'not_found') throw notFound();
  if (result.status === 'conflict') {
    throw new AppError(409, 'NOTE_VERSION_CONFLICT', 'This note changed. Reload it before editing.');
  }
  return detail(result.note);
}

export async function removeNote(db, userId, id) {
  const result = await deleteNote(db, userId, id);
  if (!result.deletedCount) throw notFound();
}
