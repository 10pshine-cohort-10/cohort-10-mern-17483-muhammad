import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthProvider.jsx';
import Feedback from '../components/Feedback.jsx';

export default function Login() {
  const { state } = useLocation();
  const { user, signIn, message } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (user) return <Navigate to="/dashboard" replace />;

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      await signIn({ email: fields.get('email').trim(), password: fields.get('password') });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-panel" aria-labelledby="login-title">
      <h1 id="login-title">Sign in</h1>
      {error ? <Feedback error>{error}</Feedback> : (
        (state?.registered || message) && <Feedback>{state?.registered ? 'Account created. Sign in to continue.' : message}</Feedback>
      )}
      <form className="auth-form" onSubmit={submit}>
        <label>
          Email
          <input name="email" type="email" autoComplete="email" defaultValue={state?.email ?? ''} maxLength={254} required />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete="current-password" maxLength={128} required />
        </label>
        <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="auth-link">New here? <Link to="/register">Create an account</Link></p>
    </section>
  );
}
