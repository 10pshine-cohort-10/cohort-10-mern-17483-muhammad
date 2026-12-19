import { useEffect, useState } from 'react';
import { listNotes } from '../api/notes.js';

const loading = { status: 'loading' };

export default function useNotes(page) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listNotes(page, controller.signal).then(({ data, pagination }) => {
      if (!controller.signal.aborted) {
        setResult({ page, attempt, status: 'ready', notes: data, pagination });
      }
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ page, attempt, status: 'error', error });
    });
    return () => controller.abort();
  }, [page, attempt]);

  const current = result?.page === page && result?.attempt === attempt ? result : loading;
  return { ...current, retry: () => setAttempt((value) => value + 1) };
}
