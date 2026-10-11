import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StockMovementsPage from './StockMovementsPage';

const products = [
  { _id: 'product-1', name: 'Match Ball' },
  { _id: 'product-2', name: 'Training Shirt' },
];
const movements = [
  {
    _id: 'movement-1',
    productId: 'product-1',
    movementType: 'sale',
    quantity: -2,
    stockBefore: 5,
    stockAfter: 3,
    reason: 'Sale checkout',
    createdAt: '2026-10-11T10:00:00.000Z',
  },
];

function response(body, ok = true, status = 200) {
  return Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
}

function renderPage() {
  return render(<MemoryRouter><StockMovementsPage /></MemoryRouter>);
}

describe('StockMovementsPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn((url) => (
      url.includes('/products')
        ? response(products)
        : response({ movements, pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } })
    )));
  });

  it('displays movement details and product names', async () => {
    renderPage();

    expect(await screen.findByText('Stock movement history')).toBeInTheDocument();
    expect((await screen.findAllByText('Match Ball')).length).toBeGreaterThan(0);
    expect(screen.getByText('Sale')).toBeInTheDocument();
    expect(screen.getByText('-2')).toBeInTheDocument();
    expect(screen.getByText('Sale checkout')).toBeInTheDocument();
  });

  it('filters by product and requests the first page', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findAllByText('Match Ball');

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Filter stock movements by product' }),
      'product-2',
    );

    expect(fetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/stock-movements?page=1&limit=10&productId=product-2'),
      expect.anything(),
    );
  });

  it('requests the next page from the backend', async () => {
    const user = userEvent.setup();
    fetch
      .mockImplementationOnce(() => response(products))
      .mockImplementationOnce(() => response({ movements, pagination: { page: 1, limit: 10, total: 11, totalPages: 2 } }))
      .mockImplementationOnce(() => response({ movements: [], pagination: { page: 2, limit: 10, total: 11, totalPages: 2 } }));
    renderPage();
    await screen.findAllByText('Match Ball');

    await user.click(screen.getByRole('button', { name: /next/i }));

    expect(fetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/stock-movements?page=2&limit=10'),
      expect.anything(),
    );
    expect(await screen.findByText('No stock movements yet')).toBeInTheDocument();
  });

  it('shows empty and API error states', async () => {
    fetch.mockImplementationOnce(() => response([]))
      .mockImplementationOnce(() => response({ movements: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } }));
    renderPage();
    expect(await screen.findByText('No stock movements yet')).toBeInTheDocument();

    fetch.mockImplementationOnce(() => response([], false, 500))
      .mockImplementationOnce(() => response({ error: 'History unavailable' }, false, 503));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('History unavailable');
  });
});
