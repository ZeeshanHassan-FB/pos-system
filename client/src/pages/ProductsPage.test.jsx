import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProductsPage from './ProductsPage';

const product = {
  _id: 'product-1',
  name: 'Notebook',
  price: 4.5,
  stock: 12,
  category: 'Stationery',
  barcode: 'NB-001',
};

function response(body, ok = true, status = 200) {
  return Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
}

describe('ProductsPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => response([product])));
  });

  function renderProducts(initialEntries = ['/products']) {
    return render(<MemoryRouter initialEntries={initialEntries}><ProductsPage /></MemoryRouter>);
  }

  it('loads and displays products and filters by name', async () => {
    const user = userEvent.setup();
    renderProducts();

    expect(await screen.findByText('Notebook')).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('Search by name'), 'pen');
    expect(screen.getByText('No products found')).toBeInTheDocument();
  });

  it('creates a product from the form', async () => {
    const user = userEvent.setup();
    fetch
      .mockImplementationOnce(() => response([]))
      .mockImplementationOnce(() => response([]))
      .mockImplementationOnce(() => response(product, true, 201));
    renderProducts();

    await screen.findByText('No products yet');
    await user.click(screen.getAllByRole('button', { name: 'Add product' })[0]);
    await user.type(screen.getByLabelText('Product name'), 'Notebook');
    await user.type(screen.getByLabelText('Price'), '4.50');
    await user.type(screen.getByLabelText('Stock'), '12');
    await user.click(screen.getAllByRole('button', { name: 'Add product' })[1]);

    expect(await screen.findByText('Product added successfully.')).toBeInTheDocument();
    expect(fetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/products'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('shows duplicate barcode errors from the API', async () => {
    const user = userEvent.setup();
    fetch
      .mockImplementationOnce(() => response([]))
      .mockImplementationOnce(() => response([]))
      .mockImplementationOnce(() => response({ error: 'Barcode must be unique' }, false, 409));
    renderProducts();

    await screen.findByText('No products yet');
    await user.click(screen.getAllByRole('button', { name: 'Add product' })[0]);
    await user.type(screen.getByLabelText('Product name'), 'Notebook');
    await user.type(screen.getByLabelText('Price'), '4.50');
    await user.type(screen.getByLabelText('Stock'), '12');
    await user.type(screen.getByLabelText('Barcode'), 'NB-001');
    await user.click(screen.getAllByRole('button', { name: 'Add product' })[1]);

    expect(await screen.findByRole('alert')).toHaveTextContent('Barcode must be unique');
  });

  it('opens the requested add form from the dashboard action', async () => {
    renderProducts(['/products?add=true']);

    expect(await screen.findByRole('heading', { name: 'Add product' })).toBeInTheDocument();
  });

  it('opens the requested edit form for the matching product', async () => {
    renderProducts(['/products?edit=product-1']);

    expect(await screen.findByRole('heading', { name: 'Edit product' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('Notebook')).toBeInTheDocument();
  });
});
