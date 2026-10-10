import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const productMock = vi.hoisted(() => ({
  create: vi.fn(),
  find: vi.fn(),
  findById: vi.fn(),
  findByIdAndUpdate: vi.fn(),
  findByIdAndDelete: vi.fn(),
}));
const categoryMock = vi.hoisted(() => ({
  findById: vi.fn(),
}));

vi.mock('./models/Product.js', () => ({
  default: productMock,
}));
vi.mock('./models/Category.js', () => ({
  default: categoryMock,
}));

import app from './app.js';

const product = {
  _id: '507f1f77bcf86cd799439011',
  name: 'Notebook',
  price: 4.5,
  stock: 12,
  category: 'Stationery',
  barcode: 'NB-001',
};

describe('products API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('assigns a valid managed category to a product', async () => {
    categoryMock.findById.mockResolvedValue({ _id: '507f1f77bcf86cd799439022', name: 'Sports' });
    productMock.create.mockResolvedValue({ ...product, categoryId: '507f1f77bcf86cd799439022', category: 'Sports' });

    const response = await request(app)
      .post('/api/products')
      .send({
        name: 'Notebook',
        price: 4.5,
        stock: 12,
        categoryId: '507f1f77bcf86cd799439022',
      });

    expect(response.status).toBe(201);
    expect(productMock.create).toHaveBeenCalledWith(expect.objectContaining({
      category: 'Sports',
      categoryId: '507f1f77bcf86cd799439022',
    }));
  });

  it('rejects an unknown managed category', async () => {
    categoryMock.findById.mockResolvedValue(null);
    const response = await request(app)
      .post('/api/products')
      .send({ name: 'Notebook', price: 4.5, stock: 12, categoryId: '507f1f77bcf86cd799439022' });
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Category not found' });
  });

  it('lists all products', async () => {
    productMock.find.mockReturnValue({
      sort: vi.fn().mockResolvedValue([product]),
    });

    const response = await request(app).get('/api/products');

    expect(response.status).toBe(200);
    expect(response.body).toEqual([product]);
  });

  it('creates a valid product', async () => {
    productMock.create.mockResolvedValue(product);

    const response = await request(app)
      .post('/api/products')
      .send({ ...product, _id: undefined });

    expect(response.status).toBe(201);
    expect(response.body).toEqual(product);
    expect(productMock.create).toHaveBeenCalledWith({
      name: 'Notebook',
      price: 4.5,
      stock: 12,
      category: 'Stationery',
      barcode: 'NB-001',
    });
  });

  it('rejects invalid product input', async () => {
    const response = await request(app)
      .post('/api/products')
      .send({ name: 'Notebook', price: -1, stock: 1.5 });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Price must be a non-negative number' });
    expect(productMock.create).not.toHaveBeenCalled();
  });

  it('returns one product by ID', async () => {
    productMock.findById.mockResolvedValue(product);

    const response = await request(app).get(`/api/products/${product._id}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(product);
  });

  it('rejects invalid product IDs', async () => {
    const response = await request(app).get('/api/products/not-an-id');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Invalid product ID' });
    expect(productMock.findById).not.toHaveBeenCalled();
  });

  it('updates a product', async () => {
    productMock.findByIdAndUpdate.mockResolvedValue({ ...product, stock: 10 });

    const response = await request(app)
      .put(`/api/products/${product._id}`)
      .send({ stock: 10 });

    expect(response.status).toBe(200);
    expect(response.body.stock).toBe(10);
    expect(productMock.findByIdAndUpdate).toHaveBeenCalledWith(
      product._id,
      { stock: 10 },
      { new: true, runValidators: true },
    );
  });

  it('deletes a product', async () => {
    productMock.findByIdAndDelete.mockResolvedValue(product);

    const response = await request(app).delete(`/api/products/${product._id}`);

    expect(response.status).toBe(204);
    expect(response.body).toEqual({});
  });

  it('returns a conflict for duplicate barcodes', async () => {
    const duplicateError = new Error('duplicate barcode');
    duplicateError.code = 11000;
    productMock.create.mockRejectedValue(duplicateError);

    const response = await request(app)
      .post('/api/products')
      .send({ name: 'Notebook', price: 4.5, stock: 1, barcode: 'NB-001' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: 'Barcode must be unique' });
  });
});
