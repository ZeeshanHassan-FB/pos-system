import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const categoryMock = vi.hoisted(() => ({
  create: vi.fn(),
  find: vi.fn(),
  findById: vi.fn(),
  findByIdAndUpdate: vi.fn(),
  findByIdAndDelete: vi.fn(),
}));
const productMock = vi.hoisted(() => ({
  countDocuments: vi.fn(),
}));

vi.mock('./models/Category.js', () => ({ default: categoryMock }));
vi.mock('./models/Product.js', () => ({ default: productMock }));
vi.mock('./middleware/authentication.js', () => ({
  requireAuthentication: (_request, _response, next) => next(),
  requireRoles: () => (_request, _response, next) => next(),
}));

import app from './app.js';

const category = {
  _id: '507f1f77bcf86cd799439011',
  name: 'Footwear',
  description: 'Shoes and boots',
};

describe('categories API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists categories alphabetically', async () => {
    categoryMock.find.mockReturnValue({ sort: vi.fn().mockResolvedValue([category]) });
    const response = await request(app).get('/api/categories');
    expect(response.status).toBe(200);
    expect(response.body).toEqual([category]);
  });

  it('creates and validates categories', async () => {
    categoryMock.create.mockResolvedValue(category);
    const response = await request(app).post('/api/categories').send({
      name: ' Footwear ',
      description: ' Shoes and boots ',
    });

    expect(response.status).toBe(201);
    expect(categoryMock.create).toHaveBeenCalledWith({
      name: 'Footwear',
      description: 'Shoes and boots',
    });

  });

  it('updates categories and returns the updated document', async () => {
    categoryMock.findByIdAndUpdate.mockResolvedValue({ ...category, name: 'Football' });
    const response = await request(app)
      .put(`/api/categories/${category._id}`)
      .send({ name: 'Football' });
    expect(response.status).toBe(200);
    expect(response.body.name).toBe('Football');
    expect(categoryMock.findByIdAndUpdate).toHaveBeenCalledWith(
      category._id,
      { name: 'Football' },
      { returnDocument: 'after', runValidators: true },
    );
  });

  it('rejects duplicate category names', async () => {
    const duplicate = new Error('duplicate name');
    duplicate.code = 11000;
    duplicate.keyPattern = { name: 1 };
    categoryMock.create.mockRejectedValue(duplicate);
    const response = await request(app).post('/api/categories').send({ name: 'Footwear' });
    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: 'Category name must be unique' });
  });

  it('prevents deleting categories used by products', async () => {
    categoryMock.findById.mockResolvedValue(category);
    productMock.countDocuments.mockResolvedValue(1);
    const response = await request(app).delete(`/api/categories/${category._id}`);
    expect(response.status).toBe(409);
    expect(response.body.error).toMatch(/in use/);
    expect(categoryMock.findByIdAndDelete).not.toHaveBeenCalled();
  });

  it('handles invalid and missing category IDs', async () => {
    expect((await request(app).get('/api/categories/not-an-id')).status).toBe(400);
    categoryMock.findById.mockResolvedValue(null);
    expect((await request(app).get(`/api/categories/${category._id}`)).status).toBe(404);
  });
});
