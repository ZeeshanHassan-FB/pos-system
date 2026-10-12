import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, X } from 'lucide-react';
import { useAuth } from '../auth/useAuth';
import { apiFetch } from '../api';
import SpiderMark from '../components/SpiderMark';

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
      <div className="login-shell">
        <aside className="login-hero" aria-label="Spider Sports brand showcase">
          <div className="login-hero-emblem">
            <svg className="login-hero-web" viewBox="0 0 320 320" fill="none" aria-hidden="true">
              <polygon points="160,18 283,89 283,231 160,302 37,231 37,89" stroke="currentColor" strokeWidth="1.2" />
              <polygon points="160,56 250,108 250,212 160,264 70,212 70,108" stroke="currentColor" strokeWidth="1.2" />
              <polygon points="160,94 217,127 217,193 160,226 103,193 103,127" stroke="currentColor" strokeWidth="1.2" />
              <line x1="160" y1="18" x2="160" y2="302" stroke="currentColor" strokeWidth="1.2" />
              <line x1="37" y1="89" x2="283" y2="231" stroke="currentColor" strokeWidth="1.2" />
              <line x1="283" y1="89" x2="37" y2="231" stroke="currentColor" strokeWidth="1.2" />
            </svg>
            <div className="login-hero-spider-frame">
              <SpiderMark size={136} className="login-hero-spider" />
            </div>
          </div>
          <div className="login-hero-copy">
            <span className="login-hero-connector" aria-hidden="true" />
            <strong className="login-hero-brand">SPIDER SPORTS</strong>
            <p className="login-hero-tagline">BUILT FOR THE GAME. READY FOR BUSINESS.</p>
          </div>
        </aside>

        <section className="login-card" aria-labelledby="login-title">
          <div className="login-brand">
            <div className="brand-mark"><SpiderMark size={22} /></div>
            <div><strong>SPIDER SPORTS</strong><span>POS workspace</span></div>
          </div>
          <div className="login-heading">
            <span className="eyebrow">Secure access</span>
            <h1 id="login-title">Welcome Back</h1>
            <h2 className="login-subtitle">Sign in to your workspace</h2>
          </div>
          {error && <div className="status-message status-message--error" role="alert"><X size={16} />{error}</div>}
          <form onSubmit={submit} className="login-form" noValidate>
            <label>Username<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
            <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            <button className="primary-button login-submit" type="submit" disabled={isSubmitting}><LogIn size={16} />{isSubmitting ? 'Signing in…' : 'Sign in'}</button>
          </form>
        </section>
      </div>
    </main>
  );
}

