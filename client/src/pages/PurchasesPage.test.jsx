import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PurchasesPage from './PurchasesPage';

const supplier = { _id: 's-1', name: 'Acme Sports' };
const product = { _id: 'p-1', name: 'Match Ball', stock: 5 };
const purchase = {
  _id: 'purchase-1',
  supplierId: 's-1',
  supplierName: 'Acme Sports',
  items: [{ productId: 'p-1', productName: 'Match Ball', quantity: 2, unitCost: 12.5, lineTotal: 25 }],
  total: 25,
  status: 'draft',
  createdAt: '2026-01-01T00:00:00.000Z',
};

function response(body, ok = true, status = 200) {
  return Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
}

describe('PurchasesPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn((url) => (
      url.includes('/purchases') ? response([purchase])
        : url.includes('/suppliers') ? response([supplier])
          : response([product])
    )));
  });

  it('loads purchase history and opens a draft form with calculated totals', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><PurchasesPage /></MemoryRouter>);
    expect(await screen.findByText('Acme Sports')).toBeInTheDocument();
    expect(screen.getByText('Rs. 25.00')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'New purchase' }));
    await user.selectOptions(screen.getByLabelText('Supplier'), 's-1');
    await user.selectOptions(screen.getByLabelText('Product 1'), 'p-1');
    await user.type(screen.getByLabelText('Unit cost 1'), '12.50');
    expect(screen.getAllByText('Rs. 12.50').length).toBeGreaterThan(0);
  });

  it('creates and receives a purchase draft', async () => {
    const user = userEvent.setup();
    const received = { ...purchase, status: 'received', receivedAt: '2026-01-02T00:00:00.000Z' };
    fetch
      .mockImplementationOnce(() => response([purchase]))
      .mockImplementationOnce(() => response([supplier]))
      .mockImplementationOnce(() => response([product]))
      .mockImplementationOnce(() => response(purchase, true, 201))
      .mockImplementationOnce(() => response([purchase]))
      .mockImplementationOnce(() => response(received));
    render(<MemoryRouter><PurchasesPage /></MemoryRouter>);
    await screen.findByText('Acme Sports');
    await user.click(screen.getByRole('button', { name: 'New purchase' }));
    await user.selectOptions(screen.getByLabelText('Supplier'), 's-1');
    await user.selectOptions(screen.getByLabelText('Product 1'), 'p-1');
    await user.clear(screen.getByLabelText('Unit cost 1'));
    await user.type(screen.getByLabelText('Unit cost 1'), '12.50');
    await user.click(screen.getByRole('button', { name: 'Create draft' }));
    expect(await screen.findByText('Purchase draft created successfully.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Receive' }));
    expect(await screen.findByText('Purchase received and stock updated successfully.')).toBeInTheDocument();
  });

  it('shows API errors and empty history', async () => {
    fetch.mockImplementationOnce(() => response({ error: 'Database unavailable' }, false, 503));
    render(<MemoryRouter><PurchasesPage /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable');
    fetch.mockImplementation(() => response([]));
    render(<MemoryRouter><PurchasesPage /></MemoryRouter>);
    expect(await screen.findByText('No purchases yet')).toBeInTheDocument();
  });
});
