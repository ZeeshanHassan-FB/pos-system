import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardPage from './DashboardPage';
import { getGreeting } from '../utils/dashboard';

const today = new Date();
const todaySaleDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}T12:00:00`;
const products = [
  { _id: 'p-1', name: 'Match Ball', price: 1250, stock: 3 },
  { _id: 'p-2', name: 'Training Shirt', price: 750, stock: 12 },
];
const sales = [
  {
    saleId: 'sale-today',
    saleDate: todaySaleDate,
    items: [{ productId: 'p-1', productName: 'Match Ball', unitPrice: 1250, quantity: 2, subtotal: 2500 }],
    grandTotal: 2500,
  },
  {
    saleId: 'sale-old',
    saleDate: '2020-01-01T12:00:00.000Z',
    items: [{ productId: 'p-2', productName: 'Training Shirt', unitPrice: 750, quantity: 1, subtotal: 750 }],
    grandTotal: 750,
  },
];

function apiResponse(body, ok = true, status = 200) {
  return Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
}

function renderDashboard() {
  return render(<MemoryRouter><DashboardPage /></MemoryRouter>);
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn((url) => (
      url.endsWith('/products') ? apiResponse(products)
        : url.endsWith('/sales') ? apiResponse(sales)
          : apiResponse({ lowStockThreshold: 5 })
    )));
  });

  it.each([
    [new Date(2026, 9, 11, 8), 'Good morning'],
    [new Date(2026, 9, 11, 14), 'Good afternoon'],
    [new Date(2026, 9, 11, 20), 'Good evening'],
  ])('selects the appropriate greeting for %s', (date, greeting) => {
    expect(getGreeting(date)).toBe(greeting);
  });

  it('welcomes the saved shop by name with useful store guidance', async () => {
    renderDashboard();

    expect(await screen.findByRole('heading', { name: /Falcon Sports/ })).toBeInTheDocument();
    expect(screen.getByText('Review sales, inventory, and store activity to keep your shop moving.')).toBeInTheDocument();
    expect(screen.getByText('Falcon Sports workspace')).toBeInTheDocument();
  });

  it('calculates live summary cards, recent sales, and low stock alerts', async () => {
    renderDashboard();

    expect(await screen.findByText("Today's sales")).toBeInTheDocument();
    expect(screen.getAllByText('Rs. 2,500.00').length).toBeGreaterThan(0);
    expect(screen.getByText('Total products')).toBeInTheDocument();
    expect(screen.getByText('Low stock products')).toBeInTheDocument();
    expect(screen.getByText('sale-today')).toBeInTheDocument();
    expect(screen.getByText('Match Ball')).toBeInTheDocument();
    expect(screen.getByText('3 left')).toBeInTheDocument();
    expect(screen.getByLabelText('Daily revenue chart')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /new sale/i })).toHaveAttribute('href', '/billing');
    expect(screen.getByRole('link', { name: /add product/i })).toHaveAttribute('href', '/products?add=true');
    expect(screen.getByRole('link', { name: /view sales/i })).toHaveAttribute('href', '/sales');
    expect(screen.getByRole('link', { name: 'Edit Match Ball' })).toHaveAttribute('href', '/products?edit=p-1');
  });

  it('shows empty states with no sales or products', async () => {
    vi.stubGlobal('fetch', vi.fn(() => apiResponse([])));
    renderDashboard();

    expect(await screen.findByText('No sales to show')).toBeInTheDocument();
    expect(screen.getByText('Inventory looks healthy')).toBeInTheDocument();
    expect(screen.getAllByText('Rs. 0.00').length).toBeGreaterThan(0);
  });

  it('shows an API error', async () => {
    vi.stubGlobal('fetch', vi.fn(() => apiResponse({ error: 'Dashboard unavailable' }, false, 503)));
    renderDashboard();

    expect(await screen.findByRole('alert')).toHaveTextContent('Dashboard unavailable');
    expect(screen.getByText('Data unavailable')).toBeInTheDocument();
  });

  it('uses a readable short identifier while preserving the full sale ID', async () => {
    const longSaleId = '2f47b8aa-5e15-4d79-8e20-123456789abc';
    vi.stubGlobal('fetch', vi.fn((url) => (
      url.endsWith('/products') ? apiResponse(products)
        : url.endsWith('/sales') ? apiResponse([{ ...sales[0], saleId: longSaleId }])
          : apiResponse({ lowStockThreshold: 5 })
    )));
    renderDashboard();

    const saleIdentifier = await screen.findByTitle(longSaleId);
    expect(saleIdentifier).toHaveTextContent('…56789abc');
    expect(saleIdentifier).not.toHaveTextContent(longSaleId);
  });

  it('provides navigation to sales, products, and sale details', async () => {
    renderDashboard();

    await screen.findByText('sale-today');
    expect(screen.getByRole('link', { name: /view all/i })).toHaveAttribute('href', '/sales');
    expect(screen.getByRole('link', { name: /view products/i })).toHaveAttribute('href', '/products');
  });
});
