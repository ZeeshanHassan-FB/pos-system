import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cookieName } from './auth/session.js';

const userMock = vi.hoisted(() => ({ findOne: vi.fn() }));
const authSessionMock = vi.hoisted(() => ({ findOne: vi.fn() }));
const productMock = vi.hoisted(() => ({ find: vi.fn(), create: vi.fn() }));
const categoryMock = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock('./models/User.js', () => ({ default: userMock }));
vi.mock('./models/AuthSession.js', () => ({ default: authSessionMock }));
vi.mock('./models/Product.js', () => ({ default: productMock }));
vi.mock('./models/Category.js', () => ({ default: categoryMock }));
vi.mock('./models/StockMovement.js', () => ({ default: { create: vi.fn() } }));
vi.mock('./models/Sale.js', () => ({ default: {} }));
vi.mock('./models/SaleReturn.js', () => ({ default: {} }));
vi.mock('./models/Purchase.js', () => ({ default: {} }));
vi.mock('./models/Supplier.js', () => ({ default: {} }));
vi.mock('./models/Settings.js', () => ({ default: {} }));

import app from './app.js';

const cashier = {
  _id: '507f1f77bcf86cd799439011',
  username: 'cashier',
  displayName: 'Store Cashier',
  role: 'cashier',
  isActive: true,
};
const admin = { ...cashier, role: 'admin', username: 'admin' };
const token = 'authorization-test-token';

function sessionQuery(result) {
  return { lean: vi.fn().mockResolvedValue(result) };
}

function authenticatedAs(user) {
  authSessionMock.findOne.mockReturnValue(sessionQuery({
    userId: user._id,
    expiresAt: new Date(Date.now() + 60_000),
  }));
  userMock.findOne.mockReturnValue(sessionQuery(user));
  return `${cookieName}=${token}`;
}

describe('business API authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    productMock.find.mockReturnValue({
      sort: vi.fn().mockResolvedValue([]),
    });
    categoryMock.create.mockResolvedValue({
      _id: '507f1f77bcf86cd799439022',
      name: 'Football',
      description: '',
    });
  });

  it('rejects unauthenticated business API access', async () => {
    const response = await request(app).get('/api/products');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Authentication required' });
  });

  it('allows a cashier to read products', async () => {
    const response = await request(app)
      .get('/api/products')
      .set('Cookie', authenticatedAs(cashier));

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it('denies cashier access to admin-only product management', async () => {
    const response = await request(app)
      .post('/api/products')
      .set('Cookie', authenticatedAs(cashier))
      .send({
        name: 'Unauthorized Product',
        price: 10,
        stock: 1,
        role: 'admin',
      });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'Insufficient permissions' });
    expect(productMock.create).not.toHaveBeenCalled();
  });

  it('allows an admin to create a category', async () => {
    const response = await request(app)
      .post('/api/categories')
      .set('Cookie', authenticatedAs(admin))
      .send({ name: 'Football' });

    expect(response.status).toBe(201);
    expect(categoryMock.create).toHaveBeenCalledWith({ name: 'Football' });
  });

  it('does not allow a client role field to elevate a cashier', async () => {
    const response = await request(app)
      .put('/api/settings')
      .set('Cookie', authenticatedAs(cashier))
      .send({ role: 'admin', shopName: 'Attacker' });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'Insufficient permissions' });
  });

  it('rejects invalid sessions', async () => {
    authSessionMock.findOne.mockReturnValue(sessionQuery(null));

    const response = await request(app)
      .get('/api/products')
      .set('Cookie', `${cookieName}=invalid-token`);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Authentication required' });
  });
});
