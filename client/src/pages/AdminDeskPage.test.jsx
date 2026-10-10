import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminDeskPage from './AdminDeskPage';

const products = [
  { _id: 'p-1', name: 'Match Ball', stock: 2 },
  { _id: 'p-2', name: 'Training Shirt', stock: 12 },
];
const sales = [{
  saleId: 'sale-1',
  saleDate: new Date().toISOString(),
  grandTotal: 2500,
}];

function response(body, ok = true, status = 200) {
  return Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
}

function renderPage() {
  return render(<MemoryRouter><AdminDeskPage /></MemoryRouter>);
}

describe('AdminDeskPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn((url) => (
      url.endsWith('/products') ? response(products)
        : url.endsWith('/sales') ? response(sales)
          : response({ lowStockThreshold: 5 })
    )));
  });

  it('shows real management metrics, activity, and quick links', async () => {
    renderPage();

    expect(await screen.findByText("Today's overview")).toBeInTheDocument();
    expect(screen.getByText('Total products')).toBeInTheDocument();
    expect(screen.getByText('sale-1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Products' })).toHaveAttribute('href', '/products');
    expect(screen.getByRole('link', { name: 'Billing' })).toHaveAttribute('href', '/billing');
    expect(screen.getByRole('link', { name: 'Sales history' })).toHaveAttribute('href', '/sales');
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
  });

  it('shows API errors without rendering fake metrics', async () => {
    vi.stubGlobal('fetch', vi.fn(() => response({ error: 'Management data unavailable' }, false, 503)));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Management data unavailable');
    expect(screen.queryByText('Total products')).not.toBeInTheDocument();
  });
});
