import { useState } from 'react';
import { Link, Outlet } from 'react-router';
import { useAuth } from '../auth/AuthProvider.jsx';
import Feedback from './Feedback.jsx';

export default function Layout() {
  const { user, status, message, retry, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  async function handleLogout() {
    setSigningOut(true);
    setLogoutError('');
    try {
      await signOut();
    } catch (error) {
      if (error.code !== 'AUTHENTICATION_REQUIRED') setLogoutError(error.message);
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <Link className="wordmark" to={user ? '/dashboard' : '/login'}>
            <span className="note-mark" aria-hidden="true" />
            Notes App
          </Link>
          {user && (
            <div className="account">
              <span title={user.email}>{user.displayName || user.email}</span>
              <button type="button" className="secondary" onClick={handleLogout} disabled={signingOut}>
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="site-main">
        {user && logoutError && <Feedback error>{logoutError}</Feedback>}
        {status === 'loading' && <Feedback>Checking your session…</Feedback>}
        {status === 'error' && (
          <div className="auth-panel">
            <h1>Couldn’t load your session</h1>
            <Feedback error>{message}</Feedback>
            <button type="button" onClick={retry}>Try again</button>
          </div>
        )}
        {status === 'ready' && <Outlet />}
      </main>
    </>
  );
}
