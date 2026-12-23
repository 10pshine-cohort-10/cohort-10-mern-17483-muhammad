import { useCallback, useEffect, useState } from 'react';
import { listNotes } from '../api/notes.js';

const loading = { status: 'loading' };

export default function useNotes({ page, q, status, sort }) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const query = JSON.stringify([page, q, status, sort]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      listNotes({ page, q, status, sort }, controller.signal).then(({ data, pagination }) => {
        if (!controller.signal.aborted) setResult({ query, attempt, status: 'ready', notes: data, pagination });
      }).catch((error) => {
        if (!controller.signal.aborted) setResult({ query, attempt, status: 'error', error });
      });
    }, q ? 250 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [page, q, status, sort, attempt, query]);

  const current = result?.query === query && (result.status === 'ready' || result.attempt === attempt) ? result : loading;
  return { ...current, retry };
}
