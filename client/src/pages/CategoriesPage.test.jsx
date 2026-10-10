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

  it('creates a category and displays API errors', async () => {
    const user = userEvent.setup();
    fetch
      .mockImplementationOnce(() => response([]))
      .mockImplementationOnce(() => response(category, true, 201));
    render(<MemoryRouter><CategoriesPage /></MemoryRouter>);
    await screen.findByText('No categories yet');
    await user.click(screen.getByRole('button', { name: 'Add category', exact: true }));
    await user.type(screen.getByLabelText('Category name'), 'Footwear');
    await user.click(screen.getAllByRole('button', { name: 'Add category' })[1]);
    expect(await screen.findByText('Category added successfully.')).toBeInTheDocument();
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
