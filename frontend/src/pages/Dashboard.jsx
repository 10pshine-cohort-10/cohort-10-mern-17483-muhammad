import { useAuth } from '../auth/AuthProvider.jsx';

export default function Dashboard() {
  const { user } = useAuth();

  return (
    <section className="dashboard" aria-labelledby="dashboard-title">
      <h1 id="dashboard-title">Dashboard</h1>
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
    </section>
  );
}
