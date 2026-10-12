import request from 'supertest';
import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const productMock = vi.hoisted(() => ({
  create: vi.fn(),
  find: vi.fn(),
  findById: vi.fn(),
  findOneAndUpdate: vi.fn(),
  findByIdAndUpdate: vi.fn(),
  findByIdAndDelete: vi.fn(),
}));
const categoryMock = vi.hoisted(() => ({
  findById: vi.fn(),
}));
const stockMovementMock = vi.hoisted(() => ({
  create: vi.fn(),
}));
const sessionMock = vi.hoisted(() => ({
  withTransaction: vi.fn(),
  endSession: vi.fn(),
}));

vi.mock('./models/Product.js', () => ({
  default: productMock,
}));
vi.mock('./models/Category.js', () => ({
  default: categoryMock,
}));
vi.mock('./models/StockMovement.js', () => ({
  default: stockMovementMock,
}));
vi.mock('./middleware/authentication.js', () => ({
  requireAuthentication: (_request, _response, next) => next(),
  requireRoles: () => (_request, _response, next) => next(),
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
    vi.spyOn(mongoose, 'startSession').mockResolvedValue(sessionMock);
    sessionMock.withTransaction.mockImplementation(async (callback) => callback());
    sessionMock.endSession.mockResolvedValue();
    productMock.findById.mockResolvedValue(product);
    productMock.findOneAndUpdate.mockResolvedValue(product);
    stockMovementMock.create.mockImplementation(async (documents, options) => {
      if (options !== undefined && !Array.isArray(documents)) {
        const validationError = new Error('StockMovement validation failed');
        validationError.name = 'ValidationError';
        validationError.errors = {
          productId: { path: 'productId', message: 'Path `productId` is required.' },
          quantity: { path: 'quantity', message: 'Path `quantity` is required.' },
          movementType: { path: 'movementType', message: 'Path `movementType` is required.' },
          stockBefore: { path: 'stockBefore', message: 'Path `stockBefore` is required.' },
          stockAfter: { path: 'stockAfter', message: 'Path `stockAfter` is required.' },
        };
        throw validationError;
      }
      return Array.isArray(documents) ? documents : [documents];
    });
  });

  it('assigns a valid managed category to a product', async () => {
    categoryMock.findById.mockResolvedValue({ _id: '507f1f77bcf86cd799439022', name: 'Sports' });
    productMock.create.mockResolvedValue([{
      ...product,
      categoryId: '507f1f77bcf86cd799439022',
      category: 'Sports',
    }]);

    const response = await request(app)
      .post('/api/products')
      .send({
        name: 'Notebook',
        price: 4.5,
        stock: 12,
        categoryId: '507f1f77bcf86cd799439022',
      });

    expect(response.status).toBe(201);
    expect(productMock.create).toHaveBeenCalledWith([expect.objectContaining({
      category: 'Sports',
      categoryId: '507f1f77bcf86cd799439022',
    })], { session: sessionMock });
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
    productMock.create.mockResolvedValue([product]);

    const response = await request(app)
      .post('/api/products')
      .send({ ...product, _id: undefined });

    expect(response.status).toBe(201);
    expect(response.body).toEqual(product);
    expect(productMock.create).toHaveBeenCalledWith([{
      name: 'Notebook',
      price: 4.5,
      stock: 12,
      category: 'Stationery',
      barcode: 'NB-001',
    }], { session: sessionMock });
    expect(stockMovementMock.create).toHaveBeenCalledWith([{
      productId: product._id,
      quantity: 12,
      movementType: 'initial',
      stockBefore: 0,
      stockAfter: 12,
      reason: 'Initial stock',
    }], { session: sessionMock });
  });

  it('creates a zero-stock product without an initial movement', async () => {
    const zeroStockProduct = { ...product, stock: 0 };
    productMock.create.mockResolvedValue(zeroStockProduct);

    const response = await request(app)
      .post('/api/products')
      .send({ ...zeroStockProduct, _id: undefined });

    expect(response.status).toBe(201);
    expect(stockMovementMock.create).not.toHaveBeenCalled();
  });

  it('rejects invalid product input', async () => {
    const response = await request(app)
      .post('/api/products')
      .send({ name: 'Notebook', price: -1, stock: 1.5 });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Price must be a non-negative number' });
    expect(productMock.create).not.toHaveBeenCalled();
  });

  it('returns a resource-neutral response for Mongoose validation errors', async () => {
    const validationError = new Error('internal schema details');
    validationError.name = 'ValidationError';
    validationError.errors = {
      price: { path: 'price', message: 'Path `price` is required.' },
    };
    productMock.create.mockRejectedValue(validationError);

    const response = await request(app)
      .post('/api/products')
      .send({ name: 'Notebook', price: 4.5, stock: 1 });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: 'Validation failed',
      details: [{ path: 'price', message: 'Path `price` is required.' }],
    });
    expect(JSON.stringify(response.body)).not.toContain('internal schema details');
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
    productMock.findById.mockReturnValue({
      session: vi.fn().mockResolvedValue(product),
    });
    productMock.findOneAndUpdate.mockResolvedValue({ ...product, stock: 10 });

    const response = await request(app)
      .put(`/api/products/${product._id}`)
      .send({ stock: 10 });

    expect(response.status).toBe(200);
    expect(response.body.stock).toBe(10);
    expect(productMock.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: product._id, stock: 12 },
      { stock: 10 },
      { returnDocument: 'after', runValidators: true, session: sessionMock },
    );
    expect(stockMovementMock.create).toHaveBeenCalledWith([{
      productId: product._id,
      quantity: -2,
      movementType: 'adjustment',
      stockBefore: 12,
      stockAfter: 10,
      reason: 'Manual stock update',
    }], { session: sessionMock });
  });

  it('records a positive manual stock adjustment', async () => {
    productMock.findById.mockReturnValue({
      session: vi.fn().mockResolvedValue({ ...product, stock: 10 }),
    });
    productMock.findOneAndUpdate.mockResolvedValue({ ...product, stock: 15 });

    const response = await request(app)
      .put(`/api/products/${product._id}`)
      .send({ stock: 15 });

    expect(response.status).toBe(200);
    expect(stockMovementMock.create).toHaveBeenCalledWith([{
      productId: product._id,
      quantity: 5,
      movementType: 'adjustment',
      stockBefore: 10,
      stockAfter: 15,
      reason: 'Manual stock update',
    }], { session: sessionMock });
  });

  it('rolls back product creation when the initial movement fails', async () => {
    productMock.create.mockResolvedValue([product]);
    stockMovementMock.create.mockRejectedValue(new Error('movement write failed'));

    const response = await request(app)
      .post('/api/products')
      .send({ ...product, _id: undefined });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Internal server error' });
    expect(sessionMock.withTransaction).toHaveBeenCalledTimes(1);
    expect(sessionMock.endSession).toHaveBeenCalledTimes(1);
  });

  it('rolls back a manual stock update when the adjustment movement fails', async () => {
    productMock.findById.mockReturnValue({
      session: vi.fn().mockResolvedValue(product),
    });
    productMock.findOneAndUpdate.mockResolvedValue({ ...product, stock: 10 });
    stockMovementMock.create.mockRejectedValue(new Error('movement write failed'));

    const response = await request(app)
      .put(`/api/products/${product._id}`)
      .send({ stock: 10 });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Internal server error' });
    expect(sessionMock.withTransaction).toHaveBeenCalledTimes(1);
    expect(sessionMock.endSession).toHaveBeenCalledTimes(1);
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
