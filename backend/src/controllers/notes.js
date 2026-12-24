import { addNote, editNote, getNote, getNotes, removeNote } from '../services/notes.js';
import { exportNotes, importNotes } from '../services/transfer.js';
import { readNoteId, readNoteInput, readPagination } from '../validators/note.js';

export function notesController(db, notify = () => {}) {
  return {
    async list(req, res) {
      return res.json(await getNotes(db, req.auth.userId, readPagination(req.query)));
    },
    async create(req, res) {
      const note = await addNote(db, req.auth.userId, readNoteInput(req.body));
      notify(req.auth.userId, { action: 'create', id: String(note.id), version: note.version });
      req.log.info({ event: 'notes.create', userId: req.auth.userId, noteId: note.id }, 'Note created');
      return res.status(201).json({ data: note });
    },
    async read(req, res) {
      const note = await getNote(db, req.auth.userId, readNoteId(req.params.id));
      return res.json({ data: note });
    },
    async update(req, res) {
      const note = await editNote(db, req.auth.userId, readNoteId(req.params.id), readNoteInput(req.body, true));
      notify(req.auth.userId, { action: 'update', id: String(note.id), version: note.version });
      req.log.info({ event: 'notes.update', userId: req.auth.userId, noteId: note.id }, 'Note updated');
      return res.json({ data: note });
    },
    async delete(req, res) {
      const id = readNoteId(req.params.id);
      await removeNote(db, req.auth.userId, id);
      notify(req.auth.userId, { action: 'delete', id });
      req.log.info({ event: 'notes.delete', userId: req.auth.userId, noteId: id }, 'Note deleted');
      return res.status(204).end();
    },
    async export(req, res) {
      const archive = await exportNotes(db, req.auth.userId);
      req.log.info({ event: 'notes.export', userId: req.auth.userId, count: archive.notes.length }, 'Notes exported');
      return res.json({ data: archive });
    },
    async import(req, res) {
      const { count, inserted } = await importNotes(db, req.auth.userId, req.body, req.get('Idempotency-Key'));
      if (inserted) notify(req.auth.userId, { action: 'import' });
      req.log.info({ event: 'notes.import', userId: req.auth.userId, count }, 'Notes imported');
      return res.status(201).json({ data: { count } });
    },
  };
}
