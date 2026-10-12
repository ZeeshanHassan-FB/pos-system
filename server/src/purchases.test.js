import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const supplierMock = vi.hoisted(() => ({ findById: vi.fn() }));
const productMock = vi.hoisted(() => ({ find: vi.fn(), updateOne: vi.fn() }));
const purchaseMock = vi.hoisted(() => ({
  find: vi.fn(),
  findById: vi.fn(),
  findByIdAndUpdate: vi.fn(),
  create: vi.fn(),
  updateOne: vi.fn(),
}));
const movementMock = vi.hoisted(() => ({ create: vi.fn() }));
const sessionMock = vi.hoisted(() => ({ withTransaction: vi.fn(), endSession: vi.fn() }));

vi.mock('./models/Supplier.js', () => ({ default: supplierMock }));
vi.mock('./models/Product.js', () => ({ default: productMock }));
vi.mock('./models/Purchase.js', () => ({ default: purchaseMock }));
vi.mock('./models/StockMovement.js', () => ({ default: movementMock }));
vi.mock('./models/Category.js', () => ({ default: {} }));
vi.mock('./models/Sale.js', () => ({ default: {} }));
vi.mock('./models/SaleReturn.js', () => ({ default: {} }));
vi.mock('./models/Settings.js', () => ({ default: {} }));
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

const supplierId = '507f1f77bcf86cd799439011';
const productId = '507f1f77bcf86cd799439012';
const purchaseId = '507f1f77bcf86cd799439013';
const supplier = { _id: supplierId, name: 'Acme Sports' };
const product = { _id: productId, name: 'Match Ball', stock: 5 };
const draft = {
  _id: purchaseId,
  supplierId,
  supplierName: supplier.name,
  items: [{ productId, productName: product.name, quantity: 2, unitCost: 12.34, lineTotal: 24.68 }],
  total: 24.68,
  status: 'draft',
};

function query(result) {
  const value = { sort: vi.fn(), session: vi.fn() };
  value.sort.mockReturnValue(value);
  value.session.mockReturnValue(value);
  value.then = (resolve, reject) => Promise.resolve(result).then(resolve, reject);
  return value;
}

describe('purchases API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionMock.withTransaction.mockImplementation(async (callback) => callback());
    sessionMock.endSession.mockResolvedValue();
    supplierMock.findById.mockResolvedValue(supplier);
    productMock.find.mockResolvedValue([product]);
    productMock.updateOne.mockResolvedValue({ modifiedCount: 1 });
    purchaseMock.create.mockResolvedValue(draft);
    purchaseMock.updateOne.mockResolvedValue({ modifiedCount: 1 });
    movementMock.create.mockResolvedValue([]);
  });

  it('creates drafts with server-calculated historical snapshots and totals', async () => {
    const response = await request(app).post('/api/purchases').send({
      supplierId,
      items: [{ productId, quantity: 2, unitCost: 12.345, total: 999 }],
      total: 999,
    });
    expect(response.status).toBe(400);

    const validResponse = await request(app).post('/api/purchases').send({
      supplierId,
      items: [{ productId, quantity: 2, unitCost: 12.34 }],
      total: 999,
    });
    expect(validResponse.status).toBe(201);
    expect(purchaseMock.create).toHaveBeenCalledWith({
      supplierId,
      supplierName: 'Acme Sports',
      items: [{ productId, productName: 'Match Ball', quantity: 2, unitCost: 12.34, lineTotal: 24.68 }],
      total: 24.68,
    });
  });

  it('validates references and purchase items', async () => {
    const invalid = await request(app).post('/api/purchases').send({
      supplierId,
      items: [{ productId, quantity: 0, unitCost: 1 }],
    });
    expect(invalid.status).toBe(400);
    supplierMock.findById.mockResolvedValue(null);
    const missingSupplier = await request(app).post('/api/purchases').send({
      supplierId,
      items: [{ productId, quantity: 1, unitCost: 1 }],
    });
    expect(missingSupplier.status).toBe(404);
    supplierMock.findById.mockResolvedValue(supplier);
    productMock.find.mockResolvedValue([]);
    const missingProduct = await request(app).post('/api/purchases').send({
      supplierId,
      items: [{ productId, quantity: 1, unitCost: 1 }],
    });
    expect(missingProduct.status).toBe(404);
  });

  it('receives a draft atomically and records purchase movements', async () => {
    supplierMock.findById.mockReturnValue(query(supplier));
    purchaseMock.findById.mockReturnValue(query(draft));
    productMock.find.mockReturnValue(query([product]));
    const response = await request(app).post(`/api/purchases/${purchaseId}/receive`);
    expect(response.status).toBe(200);
    expect(response.body.status).toBe('received');
    expect(purchaseMock.updateOne).toHaveBeenCalledWith(
      { _id: purchaseId, status: 'draft' },
      { $set: { status: 'received', receivedAt: expect.any(Date) } },
      { session: sessionMock },
    );
    expect(productMock.updateOne).toHaveBeenCalledWith(
      { _id: productId },
      { $inc: { stock: 2 } },
      { session: sessionMock },
    );
    expect(movementMock.create).toHaveBeenCalledWith(
      [{
        productId,
        quantity: 2,
        movementType: 'purchase',
        stockBefore: 5,
        stockAfter: 7,
        purchaseId,
        reason: 'Purchase receipt',
      }],
      { session: sessionMock, ordered: true },
    );
  });

  it('rejects repeated receipt attempts and invalid IDs', async () => {
    expect((await request(app).post('/api/purchases/not-an-id/receive')).status).toBe(400);
    purchaseMock.findById.mockReturnValue(query({ ...draft, status: 'received' }));
    const response = await request(app).post(`/api/purchases/${purchaseId}/receive`);
    expect(response.status).toBe(409);
    expect(purchaseMock.updateOne).not.toHaveBeenCalled();
  });

  it('returns 503 when MongoDB transaction support is unavailable', async () => {
    purchaseMock.findById.mockReturnValue(query(draft));
    sessionMock.withTransaction.mockRejectedValueOnce(new Error(
      'Transaction support is not available on standalone servers',
    ));

    const response = await request(app).post(`/api/purchases/${purchaseId}/receive`);

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error: 'Purchase receiving requires MongoDB transactions, but this database deployment does not support them.',
    });
    expect(sessionMock.endSession).toHaveBeenCalled();
  });

  it('rolls back receipt when movement creation fails', async () => {
    let persistedStock = product.stock;
    let persistedStatus = 'draft';
    sessionMock.withTransaction.mockImplementation(async (callback) => {
      try {
        await callback();
      } catch (error) {
        persistedStock = product.stock;
        persistedStatus = 'draft';
        throw error;
      }
    });
    purchaseMock.findById.mockReturnValue(query(draft));
    supplierMock.findById.mockReturnValue(query(supplier));
    productMock.find.mockReturnValue(query([product]));
    purchaseMock.updateOne.mockImplementation(async () => {
      persistedStatus = 'received';
      return { modifiedCount: 1 };
    });
    productMock.updateOne.mockImplementation(async () => {
      persistedStock += 2;
      return { modifiedCount: 1 };
    });
    movementMock.create.mockRejectedValue(new Error('movement write failed'));
    const response = await request(app).post(`/api/purchases/${purchaseId}/receive`);
    expect(response.status).toBe(500);
    expect(persistedStock).toBe(5);
    expect(persistedStatus).toBe('draft');
  });
});
