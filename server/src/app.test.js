import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from './app.js';

describe('health endpoint', () => {
  it('reports that the API is healthy', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      service: 'pos-system-api',
      database: 'disconnected',
    });
  });
});

describe('unknown routes', () => {
  it('returns a JSON 404 response', async () => {
    const response = await request(app).get('/api/missing');
    expect(response.status).toBe(404);
    expect(response.body.error).toBe('Route not found');
  });
});
