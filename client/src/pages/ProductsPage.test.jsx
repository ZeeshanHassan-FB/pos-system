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
    vi.stubGlobal('fetch', vi.fn((url) => response(url.includes('/categories') ? [] : [product])));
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

  it('filters products by category while keeping uncategorized products in All Categories', async () => {
    const user = userEvent.setup();
    const football = { _id: 'category-1', name: 'Football' };
    const products = [
      product,
      { ...product, _id: 'product-2', name: 'Match Ball', category: 'Football', categoryId: football._id },
      { ...product, _id: 'product-3', name: 'Water Bottle', category: undefined, categoryId: undefined },
      { ...product, _id: 'product-4', name: 'Football Studs', category: 'Football', categoryId: football._id },
      { ...product, _id: 'product-5', name: 'GK Gloves', category: 'Football', categoryId: football._id },
      { ...product, _id: 'product-6', name: 'Football Socks', category: 'Football', categoryId: football._id },
      { ...product, _id: 'product-7', name: 'Football Size 4', category: 'Football', categoryId: football._id },
      { ...product, _id: 'product-8', name: 'Football Size 5', category: 'Football', categoryId: football._id },
    ];
    fetch
      .mockImplementationOnce(() => response(products))
      .mockImplementationOnce(() => response([football]));
    renderProducts();

    expect(await screen.findByText('Match Ball')).toBeInTheDocument();
    expect(screen.getByText('Water Bottle')).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by category' }), football._id);
    expect(screen.getAllByRole('row')).toHaveLength(7);
    expect(screen.getByText('Football Size 5')).toBeInTheDocument();
    expect(screen.queryByText('Notebook')).not.toBeInTheDocument();
    expect(screen.queryByText('Water Bottle')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by category' }), '');
    expect(screen.getByText('Water Bottle')).toBeInTheDocument();
  });

  it('shows the product form controls with accessible labels and placeholders', async () => {
    const user = userEvent.setup();
    renderProducts();
    await screen.findByText('Notebook');
    await user.click(screen.getAllByRole('button', { name: 'Add product' })[0]);
    expect(screen.getByLabelText('Product name')).toBeRequired();
    expect(screen.getByLabelText('Product name')).toHaveAttribute('placeholder', 'e.g. Match football');
    expect(screen.getByLabelText('Price')).toHaveAttribute('type', 'number');
    expect(screen.getByRole('combobox', { name: 'Category' })).toBeInTheDocument();
    expect(screen.getByLabelText('Barcode')).toBeInTheDocument();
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
