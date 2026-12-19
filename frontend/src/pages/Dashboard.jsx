import { Link, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthProvider.jsx';
import Feedback from '../components/Feedback.jsx';
import NoteList from '../components/NoteList.jsx';
import Pagination from '../components/Pagination.jsx';
import useNotes from '../hooks/useNotes.js';

export default function Dashboard() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const requestedPage = Number(params.get('page'));
  const page = Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 1000
    ? requestedPage
    : 1;
  const { status, notes, pagination, error, retry } = useNotes(page);

  return (
    <section aria-labelledby="dashboard-title">
      <div className="notes-heading">
        <h1 id="dashboard-title">My notes</h1>
        <Link className="action-link" to="/notes/new">New note</Link>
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
          <NoteList notes={notes} page={page} />
          <Pagination
            page={page}
            hasMore={pagination.hasMore && page < 1000}
            onPageChange={(next) => setParams(next === 1 ? {} : { page: next })}
          />
        </>
      )}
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
