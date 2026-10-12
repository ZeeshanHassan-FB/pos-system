const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export function apiUrl(path) {
  return `${API_URL}${path}`;
}

export async function apiFetch(path, options = {}) {
  const response = await fetch(path.startsWith('http') ? path : apiUrl(path), {
    ...options,
    credentials: 'include',
  });

  if (response.status === 401 && !path.startsWith('/auth/')) {
    window.dispatchEvent(new CustomEvent('auth:expired'));
  }

  return response;
}
