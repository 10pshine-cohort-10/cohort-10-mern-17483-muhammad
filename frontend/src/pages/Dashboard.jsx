import { Link, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthProvider.jsx';
import Feedback from '../components/Feedback.jsx';
import NoteBackup from '../components/NoteBackup.jsx';
import NoteList from '../components/NoteList.jsx';
import Pagination from '../components/Pagination.jsx';
import useNotes from '../hooks/useNotes.js';
import useRealtime from '../hooks/useRealtime.js';

export default function Dashboard() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const requestedPage = Number(params.get('page'));
  const page = Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 1000
    ? requestedPage
    : 1;
  const q = (params.get('q') ?? '').slice(0, 100);
  const state = ['active', 'archived'].includes(params.get('status')) ? params.get('status') : '';
  const sort = params.get('sort') === 'oldest' ? 'oldest' : 'newest';
  const { status, notes, pagination, error, retry } = useNotes({ page, q: q.trim(), status: state, sort });
  useRealtime(retry);

  function changeFilter(name, value) {
    const next = new URLSearchParams(params);
    next.delete('page');
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  }

  function changePage(nextPage) {
    const next = new URLSearchParams(params);
    if (nextPage === 1) next.delete('page');
    else next.set('page', nextPage);
    setParams(next);
  }

  return (
    <section aria-labelledby="dashboard-title">
      <div className="notes-heading">
        <h1 id="dashboard-title">My notes</h1>
        <Link className="action-link" to="/notes/new">New note</Link>
      </div>
      <div className="notes-filters">
        <label htmlFor="notes-search">Search notes
          <input id="notes-search" type="search" value={q} maxLength={100}
            onChange={(event) => changeFilter('q', event.target.value)} />
        </label>
        <div>
          <label htmlFor="notes-status">Filter by status</label>
          <select id="notes-status" value={state} onChange={(event) => changeFilter('status', event.target.value)}>
            <option value="">All notes</option>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <div>
          <label htmlFor="notes-sort">Sort by</label>
          <select id="notes-sort" value={sort} onChange={(event) => changeFilter('sort', event.target.value)}>
            <option value="newest">Newest updated</option>
            <option value="oldest">Oldest updated</option>
          </select>
        </div>
      </div>
      {status === 'loading' && <Feedback>Loading notes…</Feedback>}
      {status === 'error' && (
        <div>
          <Feedback error>{error.message}</Feedback>
          <button type="button" onClick={retry}>Try again</button>
        </div>
      )}
      {status === 'ready' && (
        <>
          <NoteList notes={notes} page={page} filtered={Boolean(q.trim() || state)} />
          <Pagination
            page={page}
            hasMore={pagination.hasMore && page < 1000}
            onPageChange={changePage}
          />
        </>
      )}
      <NoteBackup userId={user.id} onImported={retry} />
      <details className="notes-profile">
        <summary>Account</summary>
        <dl className="profile">
          <div>
            <dt>Signed in as</dt>
            <dd>{user.email}</dd>
          </div>
          {user.displayName && (
            <div>
              <dt>Display name</dt>
              <dd>{user.displayName}</dd>
            </div>
          )}
        </dl>
      </details>
    </section>
  );
}
