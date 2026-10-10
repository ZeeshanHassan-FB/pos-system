import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SalesPage from './SalesPage';

const sales = [
  {
    saleId: 'sale-new',
    saleDate: '2026-10-11T09:30:00.000Z',
    items: [
      { productId: 'product-1', productName: 'Match Ball', unitPrice: 1250, quantity: 2, subtotal: 2500 },
      { productId: 'product-2', productName: 'Training Shirt', unitPrice: 750, quantity: 1, subtotal: 750 },
    ],
    grandTotal: 3250,
  },
  {
    saleId: 'sale-old',
    saleDate: '2026-10-01T09:30:00.000Z',
    items: [{ productId: 'product-3', productName: 'Socks', unitPrice: 300, quantity: 1, subtotal: 300 }],
    grandTotal: 300,
  },
];

function apiResponse(body, ok = true, status = 200) {
  return Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
}

describe('SalesPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => apiResponse(sales)));
  });

  it('loads sales and displays calculated quantities and PKR totals', async () => {
    render(<SalesPage />);

    expect(await screen.findByText('sale-new')).toBeInTheDocument();
    expect(screen.getByText('Rs. 3,250.00')).toBeInTheDocument();
    expect(screen.getByText('3', { selector: 'tbody tr:first-child td:nth-child(4)' })).toBeInTheDocument();
  });

  it('shows loading, empty, and API error states', async () => {
    vi.stubGlobal('fetch', vi.fn(() => apiResponse([])));
    render(<SalesPage />);
    expect(screen.getByText('Loading sales…')).toBeInTheDocument();
    expect(await screen.findByText('No sales yet')).toBeInTheDocument();

    vi.stubGlobal('fetch', vi.fn(() => apiResponse({ error: 'Sales service unavailable' }, false, 503)));
    render(<SalesPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Sales service unavailable');
  });

  it('filters by sale ID and date range and clears filters', async () => {
    const user = userEvent.setup();
    render(<SalesPage />);
    await screen.findByText('sale-new');

    await user.type(screen.getByRole('textbox', { name: 'Search by sale ID' }), 'old');
    expect(screen.queryByText('sale-new')).not.toBeInTheDocument();
    expect(screen.getByText('sale-old')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByText('sale-new')).toBeInTheDocument();
    expect(screen.getByText('sale-old')).toBeInTheDocument();

    await user.type(screen.getByLabelText('From date'), '2026-10-05');
    expect(screen.getByText('sale-new')).toBeInTheDocument();
    expect(screen.queryByText('sale-old')).not.toBeInTheDocument();
  });

  it('opens saved sale details and closes them without fetching products', async () => {
    const user = userEvent.setup();
    render(<SalesPage />);
    await screen.findByText('sale-new');

    await user.click(screen.getByRole('button', { name: 'View details for sale sale-new' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Match Ball');
    expect(screen.getByRole('dialog')).toHaveTextContent('Rs. 1,250.00');
    expect(screen.getByRole('dialog')).toHaveTextContent('Rs. 3,250.00');

    await user.click(screen.getByRole('button', { name: 'Close sale details' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
