import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stockMovementMock = vi.hoisted(() => ({
  find: vi.fn(),
  countDocuments: vi.fn(),
}));

vi.mock('./models/StockMovement.js', () => ({ default: stockMovementMock }));
vi.mock('./models/Settings.js', () => ({ default: {} }));
vi.mock('./models/Category.js', () => ({ default: {} }));
vi.mock('./models/Product.js', () => ({ default: {} }));
vi.mock('./models/Sale.js', () => ({ default: {} }));
vi.mock('./middleware/authentication.js', () => ({
  requireAuthentication: (_request, _response, next) => next(),
  requireRoles: () => (_request, _response, next) => next(),
}));

import app from './app.js';

const productId = '507f1f77bcf86cd799439011';

function createQuery(result) {
  const query = {
    sort: vi.fn(),
    skip: vi.fn(),
    limit: vi.fn(),
  };
  query.sort.mockReturnValue(query);
  query.skip.mockReturnValue(query);
  query.limit.mockResolvedValue(result);
  return query;
}

describe('stock movements API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns filtered movements with pagination metadata', async () => {
    const movements = [{ productId, quantity: -2, movementType: 'sale' }];
    stockMovementMock.find.mockReturnValue(createQuery(movements));
    stockMovementMock.countDocuments.mockResolvedValue(31);

    const response = await request(app)
      .get(`/api/stock-movements?productId=${productId}&page=2&limit=10`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      movements,
      pagination: { page: 2, limit: 10, total: 31, totalPages: 4 },
    });
    expect(stockMovementMock.find).toHaveBeenCalledWith({ productId });
  });

  it('rejects invalid movement history filters', async () => {
    const response = await request(app)
      .get('/api/stock-movements?productId=invalid&page=0');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Invalid product ID' });
    expect(stockMovementMock.find).not.toHaveBeenCalled();
  });

  it.each([
    ['0', 'Page and limit must be positive integers'],
    ['-1', 'Page and limit must be positive integers'],
    ['abc', 'Page and limit must be positive integers'],
  ])('rejects invalid page value %s independently', async (page, error) => {
    const response = await request(app).get(`/api/stock-movements?page=${page}`);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error });
    expect(stockMovementMock.find).not.toHaveBeenCalled();
  });

  it.each([
    ['0', 'Page and limit must be positive integers'],
    ['-1', 'Page and limit must be positive integers'],
    ['abc', 'Page and limit must be positive integers'],
  ])('rejects invalid limit value %s independently', async (limit, error) => {
    const response = await request(app).get(`/api/stock-movements?limit=${limit}`);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error });
    expect(stockMovementMock.find).not.toHaveBeenCalled();
  });

  it('rejects limits greater than 100', async () => {
    const response = await request(app).get('/api/stock-movements?limit=101');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Limit must not exceed 100' });
    expect(stockMovementMock.find).not.toHaveBeenCalled();
  });
});
