import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const productMock = vi.hoisted(() => ({
  find: vi.fn(),
  updateOne: vi.fn(),
}));
const saleMock = vi.hoisted(() => ({
  create: vi.fn(),
  find: vi.fn(),
}));
const sessionMock = vi.hoisted(() => ({
  withTransaction: vi.fn(),
  endSession: vi.fn(),
}));

vi.mock('./models/Product.js', () => ({ default: productMock }));
vi.mock('./models/Sale.js', () => ({ default: saleMock }));
vi.mock('./models/Settings.js', () => ({ default: {} }));
vi.mock('./models/Category.js', () => ({ default: { findById: vi.fn() } }));
vi.mock('mongoose', () => ({
  default: {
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

describe('sales API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionMock.withTransaction.mockImplementation(async (callback) => callback());
    sessionMock.endSession.mockResolvedValue();
    productMock.find.mockReturnValue(createQuery([product]));
    productMock.updateOne.mockResolvedValue({ modifiedCount: 1 });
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

  it('lists previous sales', async () => {
    saleMock.find.mockReturnValue(createQuery([{ saleId: 'sale-123', grandTotal: 5000 }]));

    const response = await request(app).get('/api/sales');

    expect(response.status).toBe(200);
    expect(response.body).toEqual([{ saleId: 'sale-123', grandTotal: 5000 }]);
  });
});
