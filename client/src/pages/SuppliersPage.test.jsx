import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SuppliersPage from './SuppliersPage';

const supplier = {
  _id: 's-1',
  name: 'Acme Sports',
  phone: '+1 555 0100',
  email: 'sales@acme.test',
  address: '1 Stadium Way',
  notes: 'Main supplier',
  createdAt: '2026-01-01T00:00:00.000Z',
};

function response(body, ok = true, status = 200) {
  return Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
}

describe('SuppliersPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => response([supplier])));
  });

  it('lists suppliers and supports searching', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><SuppliersPage /></MemoryRouter>);
    expect(await screen.findByText('Acme Sports')).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('Search by name'), 'shirt');
    expect(screen.getByText('No suppliers found')).toBeInTheDocument();
  });

  it('shows loading errors and empty state', async () => {
    fetch.mockImplementationOnce(() => response({ error: 'Database unavailable' }, false, 503));
    render(<MemoryRouter><SuppliersPage /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable');
    expect(screen.getByText('Unable to load suppliers')).toBeInTheDocument();

    fetch.mockImplementationOnce(() => response([]));
    render(<MemoryRouter><SuppliersPage /></MemoryRouter>);
    expect(await screen.findByText('No suppliers yet')).toBeInTheDocument();
  });

  it('creates, edits, and deletes suppliers', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('confirm', vi.fn(() => true));
    fetch
      .mockImplementationOnce(() => response([]))
      .mockImplementationOnce(() => response(supplier, true, 201))
      .mockImplementationOnce(() => response([supplier]))
      .mockImplementationOnce(() => response({ ...supplier, name: 'Global Sports' }))
      .mockImplementationOnce(() => response([{ ...supplier, name: 'Global Sports' }]))
      .mockImplementationOnce(() => response(null, true, 204))
      .mockImplementationOnce(() => response([]));
    render(<MemoryRouter><SuppliersPage /></MemoryRouter>);
    await screen.findByText('No suppliers yet');
    await user.click(screen.getByRole('button', { name: 'Add supplier', exact: true }));
    await user.type(screen.getByLabelText('Supplier name'), 'Acme Sports');
    await user.click(screen.getAllByRole('button', { name: 'Add supplier' })[1]);
    expect(await screen.findByText('Supplier added successfully.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit Acme Sports' }));
    const nameInput = screen.getByLabelText('Supplier name');
    await user.clear(nameInput);
    await user.type(nameInput, 'Global Sports');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Supplier updated successfully.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete Global Sports' }));
    expect(await screen.findByText('Supplier deleted successfully.')).toBeInTheDocument();
  });
});
