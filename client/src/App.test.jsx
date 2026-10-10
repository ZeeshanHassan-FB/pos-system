import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

function renderAt(path) {
  return render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}

describe('application navigation', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve([]),
    })));
  });

  it.each([
    ['/', 'Good morning'],
    ['/products', 'Product catalog'],
    ['/categories', 'Category catalog'],
    ['/billing', 'Current cart'],
    ['/sales', 'Completed sales'],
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
    await user.click(screen.getByRole('link', { name: 'Products' }));
    expect(await screen.findByText('Product catalog')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Products' })).toHaveClass('nav-link--active');
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveClass('nav-link--active');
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
    await user.click(screen.getByRole('link', { name: 'Open settings' }));
    expect(await screen.findByText('Shop information')).toBeInTheDocument();
  });

  it('navigates the Admin desk button and marks it active', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('link', { name: /admin desk store manager/i }));
    expect(await screen.findByText("Today's overview")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /admin desk store manager/i })).toHaveClass('profile--active');
  });
});
