import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Boxes, LogIn, X } from 'lucide-react';
import { useAuth } from '../auth/useAuth';
import { apiFetch } from '../api';

function getErrorMessage(response, body) {
  return body?.error || `Request failed (${response.status})`;
}

export default function LoginPage() {
  const { isAuthenticated, setUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setSubmitting] = useState(false);

  if (isAuthenticated) return <Navigate to={location.state?.from || '/'} replace />;

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Username and password are required.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiFetch('/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(response, body));
      const meResponse = await apiFetch('/auth/me');
      const meBody = await meResponse.json();
      if (!meResponse.ok) throw new Error(getErrorMessage(meResponse, meBody));
      setUser(meBody.user);
      navigate(location.state?.from || '/', { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <div className="login-brand"><div className="brand-mark"><Boxes size={23} /></div><div><strong>Spider Sports</strong><span>POS workspace</span></div></div>
        <div className="login-heading"><span className="eyebrow">Secure access</span><h1 id="login-title">Sign in to your workspace</h1><p>Use your Spider Sports account to continue.</p></div>
        {error && <div className="status-message status-message--error" role="alert"><X size={16} />{error}</div>}
        <form onSubmit={submit} className="login-form" noValidate>
          <label>Username<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
          <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          <button className="primary-button login-submit" type="submit" disabled={isSubmitting}><LogIn size={16} />{isSubmitting ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </section>
    </main>
  );
}
