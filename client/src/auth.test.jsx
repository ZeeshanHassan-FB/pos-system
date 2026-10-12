import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

const admin = { id: '1', username: 'admin', displayName: 'Admin User', role: 'admin' };
const cashier = { id: '2', username: 'cashier', displayName: 'Cashier User', role: 'cashier' };

function response(body, ok = true, status = ok ? 200 : 401) {
  return { ok, status, json: () => Promise.resolve(body) };
}

describe('frontend authentication', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-12T10:00:00'));
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('redirects an unauthenticated user to login and includes credentials', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(response({ error: 'Authentication required' }, false)));
    vi.stubGlobal('fetch', fetchMock);
    render(<MemoryRouter initialEntries={['/products']}><App /></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'Sign in to your workspace' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/auth/me'), expect.objectContaining({ credentials: 'include' }));
  });

  it('validates and completes login without storing credentials in browser storage', async () => {
    let loggedIn = false;
    const fetchMock = vi.fn((url) => {
      if (url.includes('/auth/me')) return Promise.resolve(loggedIn
        ? response({ user: admin })
        : response({ error: 'Authentication required' }, false));
      if (url.includes('/auth/login')) {
        loggedIn = true;
        return Promise.resolve(response({ user: admin }));
      }
      return Promise.resolve(response([]));
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>);

    await user.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Username and password are required.');
    await user.type(screen.getByLabelText('Username'), 'admin');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText(/Good (morning|afternoon|evening)/)).toBeInTheDocument();
    expect(localStorage.length).toBe(0);
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/auth/login'), expect.objectContaining({ credentials: 'include' }));
  });

  it('hides admin-only navigation for cashiers and blocks direct admin routes', async () => {
    vi.stubGlobal('fetch', vi.fn((url) => url.includes('/auth/me')
      ? Promise.resolve(response({ user: cashier }))
      : Promise.resolve(response([]))));
    render(<MemoryRouter initialEntries={['/settings']}><App /></MemoryRouter>);

    expect(await screen.findByText(/Good (morning|afternoon|evening)/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
    expect(screen.queryByText('Shop information')).not.toBeInTheDocument();
  });

  it('logs out through the backend and returns to login', async () => {
    const fetchMock = vi.fn((url) => url.includes('/auth/me')
      ? Promise.resolve(response({ user: admin }))
      : url.includes('/auth/logout')
        ? Promise.resolve(response({}, true, 204))
        : Promise.resolve(response([])));
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>);

    await user.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Sign in to your workspace' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/auth/logout'), expect.objectContaining({
      credentials: 'include',
      method: 'POST',
    }));
  });
});
