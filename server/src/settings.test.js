import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const settingsMock = vi.hoisted(() => ({
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
}));

vi.mock('./models/Settings.js', () => ({ default: settingsMock }));
vi.mock('./middleware/authentication.js', () => ({
  requireAuthentication: (_request, _response, next) => next(),
  requireRoles: () => (_request, _response, next) => next(),
}));

import app from './app.js';

const savedSettings = {
  key: 'shop',
  shopName: 'Arena Sports',
  phoneNumber: '',
  shopAddress: 'Main Street',
  currency: 'PKR',
  receiptPaperSize: 'A4',
  lowStockThreshold: 8,
};

function leanQuery(result) {
  return { lean: vi.fn().mockResolvedValue(result) };
}

describe('settings API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    settingsMock.findOne.mockReturnValue(leanQuery(null));
    settingsMock.findOneAndUpdate.mockReturnValue(leanQuery(savedSettings));
  });

  it('returns safe defaults when no settings record exists', async () => {
    const response = await request(app).get('/api/settings');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      shopName: 'Spider Sports',
      phoneNumber: '',
      shopAddress: '',
      currency: 'PKR',
      receiptPaperSize: '80mm',
      lowStockThreshold: 5,
    });
  });

  it('validates settings and persists one shop record', async () => {
    const response = await request(app)
      .put('/api/settings')
      .send(savedSettings);

    expect(response.status).toBe(200);
    expect(response.body.shopName).toBe('Arena Sports');
    expect(response.body.lowStockThreshold).toBe(8);
    expect(settingsMock.findOneAndUpdate).toHaveBeenCalledWith(
      { key: 'shop' },
      expect.objectContaining({ $set: expect.objectContaining({ receiptPaperSize: 'A4' }) }),
      expect.objectContaining({ returnDocument: 'after', upsert: true, runValidators: true }),
    );
  });

  it('rejects invalid threshold and unsupported currency', async () => {
    const invalidThreshold = await request(app)
      .put('/api/settings')
      .send({ ...savedSettings, lowStockThreshold: 1.5 });
    const invalidCurrency = await request(app)
      .put('/api/settings')
      .send({ ...savedSettings, currency: 'USD' });

    expect(invalidThreshold.status).toBe(400);
    expect(invalidThreshold.body.error).toContain('non-negative integer');
    expect(invalidCurrency.status).toBe(400);
    expect(invalidCurrency.body.error).toContain('Currency must be PKR');
    expect(settingsMock.findOneAndUpdate).not.toHaveBeenCalled();
  });
});
