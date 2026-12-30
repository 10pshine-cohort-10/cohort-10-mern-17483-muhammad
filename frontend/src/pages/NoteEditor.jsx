import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { deleteNote, getNote, saveNote } from '../api/notes.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import Feedback from '../components/Feedback.jsx';
import RichEditor from '../components/RichEditor.jsx';
import { blankDocument } from '../utils/editor.js';

const newNote = { title: '', status: 'active', contentJson: blankDocument };

export default function NoteEditor() {
  const { noteId } = useParams();
  return <EditorPage key={noteId ?? 'new'} noteId={noteId} />;
}

function EditorPage({ noteId }) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!noteId) return;
    const controller = new AbortController();
    getNote(noteId, controller.signal).then((note) => {
      if (!controller.signal.aborted) setResult({ note, attempt });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ error, attempt });
    });
    return () => controller.abort();
  }, [noteId, attempt]);

  const current = result?.attempt === attempt ? result : null;
  return (
    <section className="editor-page" aria-labelledby="editor-title">
      <div className="notes-heading">
        <h1 id="editor-title">{noteId ? 'Edit note' : 'New note'}</h1>
        <Link to="/dashboard">Back to notes</Link>
      </div>
      {noteId && !current && <Feedback>Loading note…</Feedback>}
      {current?.error && (
        <>
          <Feedback error>{current.error.message}</Feedback>
          {current.error.status !== 404 && (
            <button type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
          )}
        </>
      )}
      {(!noteId || current?.note) && <NoteForm initialNote={current?.note ?? newNote} />}
    </section>
  );
}

function NoteForm({ initialNote }) {
  const navigate = useNavigate();
  const [note, setNote] = useState(initialNote);
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState('');
  const [error, setError] = useState(null);
  const [conflict, setConflict] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const content = useRef(initialNote.contentJson);
  const savedTitle = useRef(initialNote.title);
  const lifetime = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (pending || conflict) return;
    const title = note.title.trim();
    if (!title) {
      setError('Enter a title.');
      return;
    }
    const { signal } = lifetime.current;
    setPending('save');
    setError(null);
    try {
      const fields = { title, status: note.status, contentJson: content.current };
      await saveNote(note.id, note.id ? { ...fields, version: note.version } : fields, signal);
      if (!signal.aborted) navigate('/dashboard');
    } catch (requestError) {
      if (!signal.aborted) {
        if (requestError.code === 'NOTE_VERSION_CONFLICT') setConflict(true);
        setError(requestError.message);
      }
    } finally {
      if (!signal.aborted) setPending('');
    }
  }

  async function reloadNote() {
    const { signal } = lifetime.current;
    setPending('reload');
    setError(null);
    try {
      const latest = await getNote(note.id, signal);
      if (signal.aborted) return;
      content.current = latest.contentJson;
      savedTitle.current = latest.title;
      setNote(latest);
      setRevision((value) => value + 1);
      setConflict(false);
    } catch (requestError) {
      if (!signal.aborted) setError(requestError.message);
    } finally {
      if (!signal.aborted) setPending('');
    }
  }

  async function removeNote() {
    const { signal } = lifetime.current;
    setPending('delete');
    setDeleteError('');
    try {
      await deleteNote(note.id, signal);
      if (!signal.aborted) navigate('/dashboard');
    } catch (requestError) {
      if (!signal.aborted) setDeleteError(requestError.message);
    } finally {
      if (!signal.aborted) setPending('');
    }
  }

  return (
    <>
      <form className="note-form" onSubmit={submit}>
        {error && <Feedback error>{error}</Feedback>}
        {conflict && (
          <div className="version-conflict">
            <p>Copy any edits you want to keep before replacing this draft with the saved note.</p>
            <button type="button" className="secondary" disabled={Boolean(pending)} onClick={reloadNote}>
              {pending === 'reload' ? 'Loading…' : 'Discard draft and reload'}
            </button>
          </div>
        )}
        <fieldset disabled={Boolean(pending)} className="note-fields">
          <label className="note-title">
            Title
            <input
              required
              maxLength={200}
              value={note.title}
              onChange={(event) => setNote({ ...note, title: event.target.value })}
            />
          </label>
          <label>
            <span id="note-status-label">Status</span>
            <select
              aria-labelledby="note-status-label"
              value={note.status}
              onChange={(event) => setNote({ ...note, status: event.target.value })}
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </label>
        </fieldset>
        <RichEditor
          key={revision}
          initialContent={note.contentJson}
          disabled={Boolean(pending)}
          onChange={(document) => { content.current = document; }}
        />
        <div className="note-actions">
          <button disabled={Boolean(pending) || conflict}>{pending === 'save' ? 'Saving…' : 'Save note'}</button>
          {note.id && (
            <button type="button" className="danger-outline" disabled={Boolean(pending)} onClick={() => {
              setDeleteError('');
              setConfirmDelete(true);
            }}>Delete note</button>
          )}
        </div>
      </form>
      {confirmDelete && (
        <ConfirmDialog
          title="Delete note?"
          confirmLabel="Delete note"
          busyLabel="Deleting…"
          danger
          busy={pending === 'delete'}
          error={deleteError}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={removeNote}
        >
          This will permanently delete “{savedTitle.current}”.
        </ConfirmDialog>
      )}
    </>
  );
}
