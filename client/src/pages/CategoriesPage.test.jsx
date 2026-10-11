import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CategoriesPage from './CategoriesPage';

const category = { _id: 'c-1', name: 'Footwear', description: 'Shoes', createdAt: '2026-01-01T00:00:00.000Z' };

function response(body, ok = true, status = 200) {
  return Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
}

describe('CategoriesPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => response([category])));
  });

  it('lists categories and supports searching', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><CategoriesPage /></MemoryRouter>);
    expect(await screen.findByText('Footwear')).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('Search by name'), 'shirt');
    expect(screen.getByText('No categories found')).toBeInTheDocument();
  });

  it('shows a loading error instead of an empty catalog', async () => {
    fetch.mockImplementationOnce(() => response({ error: 'Database unavailable' }, false, 503));
    render(<MemoryRouter><CategoriesPage /></MemoryRouter>);

    expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable');
    expect(screen.getByText('Unable to load categories')).toBeInTheDocument();
    expect(screen.queryByText('No categories yet')).not.toBeInTheDocument();
  });

  it('creates a category and refreshes the catalog', async () => {
    const user = userEvent.setup();
    fetch
      .mockImplementationOnce(() => response([]))
      .mockImplementationOnce(() => response(category, true, 201));
    render(<MemoryRouter><CategoriesPage /></MemoryRouter>);
    await screen.findByText('No categories yet');
    await user.click(screen.getByRole('button', { name: 'Add category', exact: true }));
    expect(screen.getByRole('form', { name: 'Add category' })).toHaveClass('category-form');
    expect(screen.getByLabelText('Description')).toHaveAttribute('rows', '4');
    await user.type(screen.getByLabelText('Category name'), 'Footwear');
    await user.click(screen.getAllByRole('button', { name: 'Add category' })[1]);
    expect(await screen.findByText('Category added successfully.')).toBeInTheDocument();
    expect(await screen.findByText('Footwear')).toBeInTheDocument();
    expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining('/categories'), expect.anything());
  });

  it('shows deletion errors from the API', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('confirm', vi.fn(() => true));
    fetch
      .mockImplementationOnce(() => response([category]))
      .mockImplementationOnce(() => response({ error: 'Category is in use by products and cannot be deleted' }, false, 409));
    render(<MemoryRouter><CategoriesPage /></MemoryRouter>);
    await user.click(await screen.findByRole('button', { name: 'Delete Footwear' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Category is in use');
  });
});
