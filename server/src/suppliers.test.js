import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const supplierMock = vi.hoisted(() => ({
  create: vi.fn(),
  find: vi.fn(),
  findById: vi.fn(),
  findByIdAndUpdate: vi.fn(),
  findByIdAndDelete: vi.fn(),
}));

vi.mock('./models/Supplier.js', () => ({ default: supplierMock }));
vi.mock('./middleware/authentication.js', () => ({
  requireAuthentication: (_request, _response, next) => next(),
  requireRoles: () => (_request, _response, next) => next(),
}));

import app from './app.js';

const supplier = {
  _id: '507f1f77bcf86cd799439011',
  name: 'Acme Sports',
  phone: '+1 555 0100',
  email: 'sales@acme.test',
  address: '1 Stadium Way',
  notes: 'Main footwear supplier',
};

describe('suppliers API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists suppliers alphabetically', async () => {
    supplierMock.find.mockReturnValue({ sort: vi.fn().mockResolvedValue([supplier]) });
    const response = await request(app).get('/api/suppliers');
    expect(response.status).toBe(200);
    expect(response.body).toEqual([supplier]);
  });

  it('creates suppliers and trims all fields', async () => {
    supplierMock.create.mockResolvedValue(supplier);
    const response = await request(app).post('/api/suppliers').send({
      name: ' Acme Sports ',
      phone: ' +1 555 0100 ',
      email: ' sales@acme.test ',
      address: ' 1 Stadium Way ',
      notes: ' Main footwear supplier ',
    });
    expect(response.status).toBe(201);
    expect(supplierMock.create).toHaveBeenCalledWith({
      name: supplier.name,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address,
      notes: supplier.notes,
    });
  });

  it.each([
    [{}, 'Name is required'],
    [{ name: '   ' }, 'Name must be a non-empty string'],
    [{ name: 'Acme', phone: 123 }, 'phone must be a string'],
  ])('rejects invalid supplier data', async (body, error) => {
    const response = await request(app).post('/api/suppliers').send(body);
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error });
  });

  it('updates suppliers and returns the updated document', async () => {
    supplierMock.findByIdAndUpdate.mockResolvedValue({ ...supplier, name: 'Global Sports' });
    const response = await request(app)
      .put(`/api/suppliers/${supplier._id}`)
      .send({ name: ' Global Sports ' });
    expect(response.status).toBe(200);
    expect(response.body.name).toBe('Global Sports');
    expect(supplierMock.findByIdAndUpdate).toHaveBeenCalledWith(
      supplier._id,
      { name: 'Global Sports' },
      { returnDocument: 'after', runValidators: true },
    );
  });

  it('rejects empty partial updates', async () => {
    const response = await request(app).put(`/api/suppliers/${supplier._id}`).send({});
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'At least one supplier field is required' });
  });

  it('handles duplicate names, invalid IDs, and missing suppliers', async () => {
    const duplicate = new Error('duplicate name');
    duplicate.code = 11000;
    duplicate.keyPattern = { name: 1 };
    supplierMock.create.mockRejectedValue(duplicate);
    const duplicateResponse = await request(app).post('/api/suppliers').send({ name: 'Acme Sports' });
    expect(duplicateResponse.status).toBe(409);
    expect(duplicateResponse.body).toEqual({ error: 'Supplier name must be unique' });

    expect((await request(app).get('/api/suppliers/not-an-id')).status).toBe(400);
    supplierMock.findById.mockResolvedValue(null);
    expect((await request(app).get(`/api/suppliers/${supplier._id}`)).status).toBe(404);
    expect((await request(app).delete(`/api/suppliers/${supplier._id}`)).status).toBe(404);
  });

  it('deletes an existing supplier', async () => {
    supplierMock.findById.mockResolvedValue(supplier);
    supplierMock.findByIdAndDelete.mockResolvedValue(supplier);
    const response = await request(app).delete(`/api/suppliers/${supplier._id}`);
    expect(response.status).toBe(204);
    expect(supplierMock.findByIdAndDelete).toHaveBeenCalledWith(supplier._id);
  });
});
