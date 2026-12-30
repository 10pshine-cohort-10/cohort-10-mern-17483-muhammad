import { useState } from 'react';
import { getCsrfToken } from '../api/client.js';
import { exportNotes, importNotes } from '../api/notes.js';
import { forgetImport, importStorageKey, rememberImport } from '../utils/import-retry.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import Feedback from './Feedback.jsx';

export default function NoteBackup({ userId, onImported }) {
  const [archive, setArchive] = useState(null);
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function readBackup(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setMessage('');
    setPending('reading');
    try {
      if (file.size > 1024 * 1024) throw new Error('Choose a JSON file no larger than 1 MiB.');
      const data = JSON.parse(await file.text());
      if (data?.version !== 1 || !Array.isArray(data.notes) || data.notes.length > 100) {
        throw new Error('Choose a version 1 backup with at most 100 notes.');
      }
      setArchive({ data, storageKey: await importStorageKey(userId, data), key: crypto.randomUUID() });
    } catch (failure) {
      setError(failure instanceof SyntaxError ? 'The backup is not valid JSON.' : failure.message);
    } finally {
      setPending('');
    }
  }

  async function download() {
    setPending('exporting');
    setError('');
    setMessage('');
    try {
      const backup = await exportNotes();
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'notes-backup.json';
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending('');
    }
  }

  async function confirmImport() {
    const token = getCsrfToken();
    setPending('importing');
    setError('');
    try {
      const key = await rememberImport(archive.storageKey, archive.key);
      if (token !== getCsrfToken()) return;
      setArchive({ ...archive, key });
      const { count } = await importNotes(archive.data, key);
      await forgetImport(archive.storageKey, key);
      setArchive(null);
      setMessage(`Imported ${count} ${count === 1 ? 'note' : 'notes'}.`);
      onImported();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending('');
    }
  }

  return (
    <details className="notes-profile">
      <summary>JSON backup</summary>
      {!archive && error && <Feedback error>{error}</Feedback>}
      {message && <Feedback>{message}</Feedback>}
      <div className="note-actions backup-actions">
        <button className="secondary" type="button" onClick={download} disabled={Boolean(pending)}>
          {pending === 'exporting' ? 'Exporting…' : 'Export notes'}
        </button>
        <label>
          Import a backup
          <input type="file" accept="application/json,.json" onChange={readBackup} disabled={Boolean(pending)} />
        </label>
      </div>
      {archive && (
        <ConfirmDialog title="Import notes?" confirmLabel="Import notes" busy={pending === 'importing'} busyLabel="Importing…"
          error={error} onCancel={() => { setArchive(null); setError(''); }} onConfirm={confirmImport}>
          This backup contains {archive.data.notes.length} {archive.data.notes.length === 1 ? 'note' : 'notes'}. Existing notes will stay in place.
        </ConfirmDialog>
      )}
    </details>
  );
}
