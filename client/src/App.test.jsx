import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

function renderAt(path) {
  return render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}

describe('application navigation', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-12T10:00:00'));
    vi.stubGlobal('fetch', vi.fn((url) => Promise.resolve({
      ok: true,
      json: () => Promise.resolve(
        url.includes('/auth/me')
          ? { user: { id: '1', username: 'admin', displayName: 'Admin User', role: 'admin' } }
        : url.includes('/stock-movements')
          ? { movements: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } }
          : url.includes('/purchases')
            ? []
          : [],
      ),
    })));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['/', /Good (morning|afternoon|evening)/],
    ['/products', 'Product catalog'],
    ['/categories', 'Category catalog'],
    ['/billing', 'Current cart'],
    ['/sales', 'Completed sales'],
    ['/stock-movements', 'Stock movement history'],
    ['/suppliers', 'Supplier directory'],
    ['/purchases', 'Purchase history'],
    ['/settings', 'Shop information'],
    ['/admin-desk', 'Today\'s overview'],
  ])('renders the correct page for %s', async (path, heading) => {
    renderAt(path);
    expect(await screen.findByText(heading)).toBeInTheDocument();
  });

  it('renders a useful not found page for unknown routes', () => {
    renderAt('/unknown');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to dashboard' })).toHaveAttribute('href', '/');
  });

  it('navigates through the sidebar and marks the current route active', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await screen.findByRole('link', { name: 'Products' });
    await user.click(screen.getByRole('link', { name: 'Products' }));
    expect(await screen.findByText('Product catalog')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Products' })).toHaveClass('nav-link--active');
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveClass('nav-link--active');
  });

  it('navigates dashboard links to their intended pages', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await screen.findByText('Recent sales');
    await user.click(screen.getByRole('link', { name: 'View all' }));
    expect(await screen.findByText('Completed sales')).toBeInTheDocument();
  });

  it('navigates the settings control to the settings page', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await screen.findByRole('link', { name: 'Open settings' });
    await user.click(screen.getByRole('link', { name: 'Open settings' }));
    expect(await screen.findByText('Shop information')).toBeInTheDocument();
  });

  it('navigates the Admin desk button and marks it active', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await screen.findByRole('link', { name: /admin user admin/i });
    await user.click(screen.getByRole('link', { name: /admin user admin/i }));
    expect(await screen.findByText("Today's overview")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /admin user admin/i })).toHaveClass('profile--active');
  });

  it('opens the setup guide and navigates from its steps', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await screen.findByRole('button', { name: /need a hand/i });
    await user.click(screen.getByRole('button', { name: /need a hand/i }));
    expect(screen.getByRole('dialog', { name: 'Setup guide' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Open Billing' }));
    expect(await screen.findByText('Current cart')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes the setup guide with Escape', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await screen.findByRole('button', { name: /need a hand/i });
    await user.click(screen.getByRole('button', { name: /need a hand/i }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
