import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { register } from '../api/auth.js';
import { useAuth } from '../auth/AuthProvider.jsx';
import Feedback from '../components/Feedback.jsx';

export default function Register() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (user) return <Navigate to="/dashboard" replace />;

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const email = fields.get('email').trim();
    const displayName = fields.get('displayName').trim();
    const password = fields.get('password');
    setBusy(true);
    setError('');
    try {
      await register({ email, password, ...(displayName && { displayName }) });
      navigate('/login', { replace: true, state: { email, registered: true } });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-panel" aria-labelledby="register-title">
      <h1 id="register-title">Create an account</h1>
      {error && <Feedback error>{error}</Feedback>}
      <form className="auth-form" onSubmit={submit}>
        <label>
          Display name <span className="optional">(optional)</span>
          <input name="displayName" autoComplete="nickname" maxLength={80} />
        </label>
        <label>
          Email
          <input name="email" type="email" autoComplete="email" maxLength={254} required />
        </label>
        <label>
          <span id="register-password-label">Password</span>
          <input name="password" type="password" autoComplete="new-password" minLength={15} maxLength={128}
            aria-labelledby="register-password-label" aria-describedby="password-help" required />
          <span className="optional" id="password-help">Use at least 15 characters.</span>
        </label>
        <button disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="auth-link">Already registered? <Link to="/login">Sign in</Link></p>
    </section>
  );
}
