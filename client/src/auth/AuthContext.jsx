import { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { apiFetch } from '../api';
import { AuthContext } from './context';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let active = true;
    apiFetch('/auth/me')
      .then(async (response) => {
        const body = await response.json();
        if (response.status === 401) return null;
        if (!response.ok) throw new Error(body?.error || `Request failed (${response.status})`);
        return body.user;
      })
      .then((authenticatedUser) => {
        if (!active) return;
        setUser(authenticatedUser);
        setStatus('ready');
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setStatus('ready');
      });

    function expireSession() {
      setUser(null);
      setStatus('ready');
    }
    window.addEventListener('auth:expired', expireSession);
    return () => {
      active = false;
      window.removeEventListener('auth:expired', expireSession);
    };
  }, []);

  const value = useMemo(() => ({
    user,
    status,
    isAuthenticated: Boolean(user),
    setUser,
    logout: async () => {
      const response = await apiFetch('/auth/logout', { method: 'POST' });
      if (!response.ok && response.status !== 204) {
        const body = await response.json();
        throw new Error(body?.error || `Request failed (${response.status})`);
      }
      setUser(null);
    },
  }), [status, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

AuthProvider.propTypes = { children: PropTypes.node.isRequired };
