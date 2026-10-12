import request from 'supertest';
import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const productMock = vi.hoisted(() => ({
  find: vi.fn(),
  updateOne: vi.fn(),
}));
const saleMock = vi.hoisted(() => ({
  create: vi.fn(),
  find: vi.fn(),
  findOne: vi.fn(),
  updateOne: vi.fn(),
}));
const saleReturnMock = vi.hoisted(() => ({
  create: vi.fn(),
  find: vi.fn(),
  findOne: vi.fn(),
}));
const stockMovementMock = vi.hoisted(() => ({
  create: vi.fn(),
}));
const sessionMock = vi.hoisted(() => ({
  withTransaction: vi.fn(),
  endSession: vi.fn(),
}));

vi.mock('./models/Product.js', () => ({ default: productMock }));
vi.mock('./models/Sale.js', () => ({ default: saleMock }));
vi.mock('./models/SaleReturn.js', () => ({ default: saleReturnMock }));
vi.mock('./models/StockMovement.js', () => ({ default: stockMovementMock }));
vi.mock('./models/Settings.js', () => ({ default: {} }));
vi.mock('./models/Category.js', () => ({ default: { findById: vi.fn() } }));
vi.mock('./middleware/authentication.js', () => ({
  requireAuthentication: (_request, _response, next) => next(),
  requireRoles: () => (_request, _response, next) => next(),
}));
vi.mock('mongoose', () => ({
  default: {
    Schema: class MockSchema {
      static Types = { ObjectId: class MockObjectId {} };

      index() {}
    },
    model: vi.fn(() => ({})),
    isValidObjectId: vi.fn((id) => /^[a-f0-9]{24}$/i.test(id)),
    startSession: vi.fn(async () => sessionMock),
  },
}));

import app from './app.js';

const productId = '507f1f77bcf86cd799439011';
const product = {
  _id: productId,
  name: 'Match Ball',
  price: 2500,
  stock: 5,
};

function createQuery(result) {
  return {
    session: vi.fn().mockResolvedValue(result),
    sort: vi.fn().mockResolvedValue(result),
  };
}

function createSessionQuery(result) {
  return { session: vi.fn().mockResolvedValue(result) };
}

describe('sales API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionMock.withTransaction.mockImplementation(async (callback) => callback());
    sessionMock.endSession.mockResolvedValue();
    productMock.find.mockReturnValue(createQuery([product]));
    productMock.updateOne.mockResolvedValue({ modifiedCount: 1 });
    saleMock.updateOne.mockResolvedValue({ modifiedCount: 1 });
    saleReturnMock.findOne.mockResolvedValue(null);
    saleReturnMock.create.mockResolvedValue([{
      returnId: 'return-123',
      saleId: 'sale-123',
      requestId: 'request-123',
      refundTotal: 5000,
      reason: 'Customer return',
    }]);
    saleMock.create.mockResolvedValue([{
      saleId: 'sale-123',
      items: [{
        productId,
        productName: 'Match Ball',
        unitPrice: 2500,
        quantity: 2,
        subtotal: 5000,
      }],
      grandTotal: 5000,
    }]);
    stockMovementMock.create.mockImplementation(async (documents, options) => {
      if (options?.session && !options?.ordered && Array.isArray(documents) && documents.length > 1) {
        throw new Error('Cannot call `create()` with a session and multiple documents unless `ordered: true` is set');
      }
      return documents;
    });
  });

  it('validates cart data before starting a transaction', async () => {
    const response = await request(app)
      .post('/api/sales')
      .send({ items: [{ productId: 'invalid', quantity: 1 }] });

    expect(response.status).toBe(400);
    expect(response.body.error).toContain('valid product ID');
  });

  it('creates a sale using database prices and updates stock atomically', async () => {
    const response = await request(app)
      .post('/api/sales')
      .send({ items: [{ productId, quantity: 2, unitPrice: 1, subtotal: 1 }] });

    expect(response.status).toBe(201);
    expect(response.body.grandTotal).toBe(5000);
    expect(productMock.updateOne).toHaveBeenCalledWith(
      { _id: productId, stock: { $gte: 2 } },
      { $inc: { stock: -2 } },
      { session: sessionMock },
    );
    expect(saleMock.create).toHaveBeenCalledWith(
      [{
        items: [{
          productId,
          productName: 'Match Ball',
          unitPrice: 2500,
          quantity: 2,
          subtotal: 5000,
        }],
        grandTotal: 5000,
      }],
      { session: sessionMock },
    );
    expect(stockMovementMock.create).toHaveBeenCalledWith(
      [{
        productId,
        quantity: -2,
        movementType: 'sale',
        stockBefore: 5,
        stockAfter: 3,
        saleId: 'sale-123',
        reason: 'Sale checkout',
      }],
      { session: sessionMock, ordered: true },
    );
  });

  it('rounds decimal prices and totals to cents across multiple sale items', async () => {
    const secondProductId = '507f1f77bcf86cd799439012';
    const products = [
      { ...product, price: 0.1, stock: 5 },
      { ...product, _id: secondProductId, name: 'Training Cone', price: 0.2, stock: 5 },
    ];
    productMock.find.mockReturnValue(createQuery(products));
    saleMock.create.mockImplementation(async (documents) => [{
      ...documents[0],
      saleId: 'sale-decimal',
    }]);

    const response = await request(app)
      .post('/api/sales')
      .send({
        items: [
          { productId, quantity: 3 },
          { productId: secondProductId, quantity: 2 },
        ],
      });

    expect(response.status).toBe(201);
    expect(saleMock.create).toHaveBeenCalledWith(
      [{
        items: [
          {
            productId,
            productName: 'Match Ball',
            unitPrice: 0.1,
            quantity: 3,
            subtotal: 0.3,
          },
          {
            productId: secondProductId,
            productName: 'Training Cone',
            unitPrice: 0.2,
            quantity: 2,
            subtotal: 0.4,
          },
        ],
        grandTotal: 0.7,
      }],
      { session: sessionMock },
    );
    expect(stockMovementMock.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({ productId, quantity: -3, movementType: 'sale', saleId: 'sale-decimal' }),
        expect.objectContaining({ productId: secondProductId, quantity: -2, movementType: 'sale', saleId: 'sale-decimal' }),
      ],
      { session: sessionMock, ordered: true },
    );
  });

  it('rolls back stock and sale creation when movement creation fails', async () => {
    let persistedStock = product.stock;
    const persistedSales = [];
    const originalStock = persistedStock;
    sessionMock.withTransaction.mockImplementation(async (callback) => {
      try {
        await callback();
      } catch (error) {
        persistedStock = originalStock;
        persistedSales.length = 0;
        throw error;
      }
    });
    productMock.updateOne.mockImplementation(async (_filter, update) => {
      persistedStock += update.$inc.stock;
      return { modifiedCount: 1 };
    });
    saleMock.create.mockImplementation(async (documents) => {
      persistedSales.push(...documents);
      return [{ ...documents[0], saleId: 'sale-rollback' }];
    });
    stockMovementMock.create.mockRejectedValue(new Error('movement write failed'));

    const response = await request(app)
      .post('/api/sales')
      .send({ items: [{ productId, quantity: 2 }] });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Internal server error' });
    expect(persistedStock).toBe(5);
    expect(persistedSales).toEqual([]);
    expect(productMock.updateOne).toHaveBeenCalled();
    expect(saleMock.create).toHaveBeenCalled();
    expect(stockMovementMock.create).toHaveBeenCalled();
  });

  it('rejects insufficient stock without saving a sale', async () => {
    productMock.find.mockReturnValue(createQuery([{ ...product, stock: 1 }]));

    const response = await request(app)
      .post('/api/sales')
      .send({ items: [{ productId, quantity: 2 }] });

    expect(response.status).toBe(409);
    expect(response.body.error).toContain('Insufficient stock');
    expect(productMock.updateOne).not.toHaveBeenCalled();
    expect(saleMock.create).not.toHaveBeenCalled();
  });

  it('creates a return using the original sale price and restores stock atomically', async () => {
    const returnSale = {
      saleId: 'sale-123',
      saleDate: '2026-10-11T00:00:00.000Z',
      items: [{
        productId,
        productName: 'Match Ball',
        unitPrice: 2500,
        quantity: 2,
        returnedQuantity: 0,
        subtotal: 5000,
      }],
      grandTotal: 5000,
    };
    saleMock.findOne.mockReturnValue(createSessionQuery(returnSale));
    saleReturnMock.create.mockImplementation(async (documents) => documents);

    const response = await request(app)
      .post('/api/sales/sale-123/returns')
      .send({ requestId: 'request-123', reason: 'Customer return', items: [{ productId, quantity: 1 }] });

    expect(response.status).toBe(201);
    expect(response.body.return.refundTotal).toBe(2500);
    expect(saleMock.updateOne).toHaveBeenCalledWith(
      expect.objectContaining({
        saleId: 'sale-123',
        items: {
          $elemMatch: expect.objectContaining({ productId, $or: expect.any(Array) }),
        },
      }),
      { $inc: { 'items.$[item].returnedQuantity': 1 } },
      expect.objectContaining({ session: sessionMock }),
    );
    expect(productMock.updateOne).toHaveBeenCalledWith(
      { _id: productId },
      { $inc: { stock: 1 } },
      { session: sessionMock },
    );
    expect(saleReturnMock.create).toHaveBeenCalledWith(
      [expect.objectContaining({
        saleId: 'sale-123',
        requestId: 'request-123',
        refundTotal: 2500,
        reason: 'Customer return',
      })],
      { session: sessionMock },
    );
    expect(stockMovementMock.create).toHaveBeenCalledWith(
      [expect.objectContaining({
        productId,
        quantity: 1,
        movementType: 'return',
        saleId: 'sale-123',
      })],
      { session: sessionMock, ordered: true },
    );
  });

  it('creates a return across multiple distinct products with ordered stock movements', async () => {
    const secondProductId = '507f1f77bcf86cd799439012';
    const returnSale = {
      saleId: 'sale-multi',
      saleDate: '2026-10-11T00:00:00.000Z',
      items: [
        {
          productId,
          productName: 'Match Ball',
          unitPrice: 2500,
          quantity: 2,
          returnedQuantity: 0,
          subtotal: 5000,
        },
        {
          productId: secondProductId,
          productName: 'Training Cone',
          unitPrice: 500,
          quantity: 3,
          returnedQuantity: 0,
          subtotal: 1500,
        },
      ],
      grandTotal: 6500,
    };
    saleMock.findOne.mockReturnValue(createSessionQuery(returnSale));
    productMock.find.mockReturnValue(createQuery([
      product,
      { ...product, _id: secondProductId, name: 'Training Cone', price: 500, stock: 10 },
    ]));
    saleReturnMock.create.mockImplementation(async (documents) => documents);

    const response = await request(app)
      .post('/api/sales/sale-multi/returns')
      .send({
        requestId: 'request-multi',
        reason: 'Customer return',
        items: [
          { productId, quantity: 1 },
          { productId: secondProductId, quantity: 2 },
        ],
      });

    expect(response.status).toBe(201);
    expect(response.body.return.refundTotal).toBe(3500);
    expect(stockMovementMock.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({ productId, quantity: 1, movementType: 'return', saleId: 'sale-multi' }),
        expect.objectContaining({ productId: secondProductId, quantity: 2, movementType: 'return', saleId: 'sale-multi' }),
      ],
      { session: sessionMock, ordered: true },
    );
  });

  it('rounds decimal refunds using the original sale price', async () => {
    const returnSale = {
      saleId: 'sale-decimal',
      items: [{
        productId,
        productName: 'Match Ball',
        unitPrice: 0.1,
        quantity: 3,
        returnedQuantity: 0,
        subtotal: 0.3,
      }],
      grandTotal: 0.3,
    };
    saleMock.findOne.mockReturnValue(createSessionQuery(returnSale));
    saleReturnMock.create.mockImplementation(async (documents) => documents);

    const response = await request(app)
      .post('/api/sales/sale-decimal/returns')
      .send({ requestId: 'request-decimal', reason: 'Customer return', items: [{ productId, quantity: 3 }] });

    expect(response.status).toBe(201);
    expect(response.body.return.items[0]).toMatchObject({
      unitPrice: 0.1,
      refundAmount: 0.3,
    });
    expect(response.body.return.refundTotal).toBe(0.3);
  });

  it('rejects a return beyond the remaining quantity', async () => {
    saleMock.findOne.mockReturnValue(createSessionQuery({
      saleId: 'sale-123',
      items: [{ ...product, productId, quantity: 2, returnedQuantity: 1, subtotal: 5000 }],
      grandTotal: 5000,
    }));

    const response = await request(app)
      .post('/api/sales/sale-123/returns')
      .send({ requestId: 'request-123', reason: 'Too many', items: [{ productId, quantity: 2 }] });

    expect(response.status).toBe(409);
    expect(saleMock.updateOne).not.toHaveBeenCalled();
    expect(productMock.updateOne).not.toHaveBeenCalled();
  });

  it('returns the existing record for a duplicate request ID', async () => {
    const existingReturn = { returnId: 'return-123', saleId: 'sale-123', requestId: 'request-123' };
    saleReturnMock.findOne.mockResolvedValue(existingReturn);

    const response = await request(app)
      .post('/api/sales/sale-123/returns')
      .send({ requestId: 'request-123', reason: 'Duplicate', items: [{ productId, quantity: 1 }] });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ return: existingReturn, duplicate: true });
    expect(mongoose.startSession).not.toHaveBeenCalled();
  });

  it.each([
    [{ requestId: '', reason: 'Reason', items: [{ productId, quantity: 1 }] }, 'Return request ID is required'],
    [{ requestId: 'request-123', reason: '', items: [{ productId, quantity: 1 }] }, 'Return reason is required'],
    [{ requestId: 'request-123', reason: 'Reason', items: [{ productId, quantity: 0 }] }, 'Each return quantity must be a positive integer'],
  ])('rejects invalid return input', async (body, error) => {
    const response = await request(app).post('/api/sales/sale-123/returns').send(body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error });
  });

  it('rolls back a return when movement creation fails', async () => {
    const returnSale = {
      saleId: 'sale-123',
      items: [{ productId, productName: 'Match Ball', unitPrice: 2500, quantity: 2, returnedQuantity: 0 }],
      grandTotal: 5000,
    };
    let persistedStock = product.stock;
    let persistedReturnedQuantity = 0;
    sessionMock.withTransaction.mockImplementation(async (callback) => {
      try {
        await callback();
      } catch (error) {
        persistedStock = product.stock;
        persistedReturnedQuantity = 0;
        throw error;
      }
    });
    saleMock.findOne.mockReturnValue(createSessionQuery(returnSale));
    saleMock.updateOne.mockImplementation(async () => {
      persistedReturnedQuantity = 1;
      return { modifiedCount: 1 };
    });
    productMock.updateOne.mockImplementation(async () => {
      persistedStock += 1;
      return { modifiedCount: 1 };
    });
    stockMovementMock.create.mockRejectedValue(new Error('movement write failed'));

    const response = await request(app)
      .post('/api/sales/sale-123/returns')
      .send({ requestId: 'request-rollback', reason: 'Damaged', items: [{ productId, quantity: 1 }] });

    expect(response.status).toBe(500);
    expect(persistedStock).toBe(5);
    expect(persistedReturnedQuantity).toBe(0);
    expect(saleReturnMock.create).toHaveBeenCalled();
  });

  it('lists previous sales', async () => {
    saleMock.find.mockReturnValue(createQuery([{ saleId: 'sale-123', grandTotal: 5000 }]));

    const response = await request(app).get('/api/sales');

    expect(response.status).toBe(200);
    expect(response.body).toEqual([{ saleId: 'sale-123', grandTotal: 5000 }]);
  });
});
