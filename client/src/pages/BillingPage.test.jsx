import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BillingPage from './BillingPage';

const products = [
  { _id: 'ball-1', name: 'Match Ball', price: 25, stock: 2, category: 'Football' },
  { _id: 'shirt-1', name: 'Training Shirt', price: 30, stock: 5, category: 'Apparel' },
];

function apiResponse(body, ok = true, status = 200) {
  return Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
}

describe('BillingPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => apiResponse(products)));
    vi.stubGlobal('confirm', vi.fn(() => true));
    vi.stubGlobal('print', vi.fn());
  });

  it('loads products and adds an item to the cart', async () => {
    const user = userEvent.setup();
    render(<BillingPage />);

    expect(await screen.findByText('Match Ball')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Add' })[0]);

    expect(screen.getByRole('heading', { name: 'Current cart' })).toBeInTheDocument();
    expect(screen.getByText('Rs. 25.00', { selector: '.cart-total strong' })).toBeInTheDocument();
  });

  it('filters product selection by category without changing cart behavior', async () => {
    const user = userEvent.setup();
    render(<BillingPage />);

    await screen.findByText('Match Ball');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by category' }), 'Football');
    expect(screen.getByText('Match Ball')).toBeInTheDocument();
    expect(screen.queryByText('Training Shirt')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Rs. 25.00', { selector: '.cart-total strong' })).toBeInTheDocument();
  });

  it('changes quantities without exceeding stock and calculates totals', async () => {
    const user = userEvent.setup();
    render(<BillingPage />);

    await screen.findByText('Match Ball');
    await user.click(screen.getAllByRole('button', { name: 'Add' })[0]);
    await user.click(screen.getByRole('button', { name: 'Increase Match Ball quantity' }));
    expect(screen.getByText('Rs. 50.00', { selector: '.cart-total strong' })).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Increase Match Ball quantity' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Decrease Match Ball quantity' }));
    expect(screen.getByText('Rs. 25.00', { selector: '.cart-total strong' })).toBeInTheDocument();
  });

  it('removes items and clears the cart with confirmation', async () => {
    const user = userEvent.setup();
    render(<BillingPage />);

    await screen.findByText('Match Ball');
    await user.click(screen.getAllByRole('button', { name: 'Add' })[0]);
    await user.click(screen.getByRole('button', { name: 'Remove Match Ball' }));
    expect(screen.getByText('Your cart is empty')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Add' })[0]);
    await user.click(screen.getByRole('button', { name: 'Clear cart' }));
    expect(confirm).toHaveBeenCalledWith('Clear all items from the cart?');
    expect(screen.getByText('Your cart is empty')).toBeInTheDocument();
  });

  it('completes a sale, refreshes stock, and displays a receipt', async () => {
    const user = userEvent.setup();
    const sale = {
      saleId: 'sale-123',
      saleDate: '2026-10-11T00:00:00.000Z',
      items: [{
        productId: 'ball-1',
        productName: 'Match Ball',
        unitPrice: 25,
        quantity: 1,
        subtotal: 25,
      }],
      grandTotal: 25,
    };
    fetch
      .mockImplementationOnce(() => apiResponse(products))
      .mockImplementationOnce(() => apiResponse(sale, true, 201))
      .mockImplementationOnce(() => apiResponse([{ ...products[0], stock: 1 }, products[1]]));
    render(<BillingPage />);

    await screen.findByText('Match Ball');
    await user.click(screen.getAllByRole('button', { name: 'Add' })[0]);
    await user.click(screen.getByRole('button', { name: 'Complete sale' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Sale completed successfully.');
    expect(screen.getByText('sale-123')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'SPIDER SPORTS' })).toBeInTheDocument();
    expect(screen.getByText('PAID')).toBeInTheDocument();
    expect(screen.getByText('Rs. 25.00', { selector: '.receipt-grand-total strong' })).toBeInTheDocument();
    expect(screen.getByText('1 in stock')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Print receipt' }));
    expect(print).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
    act(() => window.dispatchEvent(new Event('afterprint')));
    expect(screen.getByRole('heading', { name: 'SPIDER SPORTS' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Done' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('heading', { name: 'SPIDER SPORTS' })).not.toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('closes the completed-sale receipt without changing the sale or cart state', async () => {
    const user = userEvent.setup();
    const sale = {
      saleId: 'sale-456',
      saleDate: '2026-10-11T00:00:00.000Z',
      items: [{
        productId: 'ball-1',
        productName: 'Match Ball',
        unitPrice: 25,
        quantity: 1,
        subtotal: 25,
      }],
      grandTotal: 25,
    };
    fetch
      .mockImplementationOnce(() => apiResponse(products))
      .mockImplementationOnce(() => apiResponse(sale, true, 201))
      .mockImplementationOnce(() => apiResponse([{ ...products[0], stock: 1 }, products[1]]));
    render(<BillingPage />);

    await screen.findByText('Match Ball');
    await user.click(screen.getAllByRole('button', { name: 'Add' })[0]);
    await user.click(screen.getByRole('button', { name: 'Complete sale' }));
    await screen.findByRole('dialog');
    await user.click(screen.getByRole('button', { name: 'Close receipt' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Sale ID: sale-456 · Rs. 25.00')).toBeInTheDocument();
    expect(screen.getByText('Your cart is empty')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('preserves the cart when checkout fails', async () => {
    const user = userEvent.setup();
    fetch
      .mockImplementationOnce(() => apiResponse(products))
      .mockImplementationOnce(() => apiResponse({ error: 'Insufficient stock for Match Ball' }, false, 409));
    render(<BillingPage />);

    await screen.findByText('Match Ball');
    await user.click(screen.getAllByRole('button', { name: 'Add' })[0]);
    await user.click(screen.getByRole('button', { name: 'Complete sale' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Insufficient stock for Match Ball');
    expect(screen.getByText('Rs. 25.00', { selector: '.cart-total strong' })).toBeInTheDocument();
  });
});
