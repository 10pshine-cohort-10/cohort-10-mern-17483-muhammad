import { addNote, editNote, getNote, getNotes, removeNote } from '../services/notes.js';
import { readNoteId, readNoteInput, readPagination } from '../validators/note.js';

export function notesController(db) {
  return {
    async list(req, res) {
      return res.json(await getNotes(db, req.auth.userId, readPagination(req.query)));
    },
    async create(req, res) {
      const note = await addNote(db, req.auth.userId, readNoteInput(req.body));
      req.log.info({ event: 'notes.create', userId: req.auth.userId, noteId: note.id }, 'Note created');
      return res.status(201).json({ data: note });
    },
    async read(req, res) {
      const note = await getNote(db, req.auth.userId, readNoteId(req.params.id));
      return res.json({ data: note });
    },
    async update(req, res) {
      const note = await editNote(db, req.auth.userId, readNoteId(req.params.id), readNoteInput(req.body, true));
      req.log.info({ event: 'notes.update', userId: req.auth.userId, noteId: note.id }, 'Note updated');
      return res.json({ data: note });
    },
    async delete(req, res) {
      const id = readNoteId(req.params.id);
      await removeNote(db, req.auth.userId, id);
      req.log.info({ event: 'notes.delete', userId: req.auth.userId, noteId: id }, 'Note deleted');
      return res.status(204).end();
    },
  };
}
