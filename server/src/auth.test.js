import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const userMock = vi.hoisted(() => ({
  findOne: vi.fn(),
}));
const authSessionMock = vi.hoisted(() => ({
  create: vi.fn(),
  findOne: vi.fn(),
  deleteOne: vi.fn(),
}));
const argon2Mock = vi.hoisted(() => ({
  verify: vi.fn(),
}));

vi.mock('./models/User.js', () => ({ default: userMock }));
vi.mock('./models/AuthSession.js', () => ({ default: authSessionMock }));
vi.mock('argon2', () => ({ default: argon2Mock }));

import app from './app.js';
import { loginRateLimiter } from './middleware/rateLimiter.js';

const user = {
  _id: '507f1f77bcf86cd799439011',
  username: 'admin',
  displayName: 'Store Admin',
  passwordHash: '$argon2id$v=19$hash',
  role: 'admin',
  isActive: true,
};

function userQuery(result) {
  const query = {
    lean: vi.fn().mockResolvedValue(result),
    select: vi.fn(),
  };
  query.select.mockReturnValue(query);
  return query;
}

function sessionQuery(result) {
  return { lean: vi.fn().mockResolvedValue(result) };
}

describe('authentication API', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await loginRateLimiter.resetStore();
    userMock.findOne.mockReturnValue(userQuery(user));
    authSessionMock.create.mockResolvedValue({});
    authSessionMock.findOne.mockReturnValue(sessionQuery({
      userId: user._id,
      expiresAt: new Date(Date.now() + 60_000),
    }));
    authSessionMock.deleteOne.mockResolvedValue({ deletedCount: 1 });
    argon2Mock.verify.mockResolvedValue(true);
  });

  it('logs in with a valid password and creates an HTTP-only session cookie', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ username: ' ADMIN ', password: 'correct-password' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      user: {
        id: user._id,
        username: 'admin',
        displayName: 'Store Admin',
        role: 'admin',
      },
    });
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/);
    expect(response.headers['set-cookie'][0]).toMatch(/SameSite=Lax/);
    expect(authSessionMock.create).toHaveBeenCalledWith(expect.objectContaining({
      userId: user._id,
      tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      expiresAt: expect.any(Date),
    }));
    expect(response.headers['set-cookie'][0]).not.toContain(
      authSessionMock.create.mock.calls[0][0].tokenHash,
    );
  });

  it('rejects invalid usernames and passwords with a generic response', async () => {
    userMock.findOne.mockReturnValue(userQuery(null));
    const unknownUserResponse = await request(app)
      .post('/api/auth/login')
      .send({ username: 'missing', password: 'wrong-password' });

    expect(unknownUserResponse.status).toBe(401);
    expect(unknownUserResponse.body).toEqual({ error: 'Invalid username or password' });

    userMock.findOne.mockReturnValue(userQuery(user));
    argon2Mock.verify.mockResolvedValue(false);
    const wrongPasswordResponse = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'wrong-password' });

    expect(wrongPasswordResponse.status).toBe(401);
    expect(wrongPasswordResponse.body).toEqual({ error: 'Invalid username or password' });
    expect(authSessionMock.create).not.toHaveBeenCalled();
  });

  it('rejects disabled users without verifying or creating a session', async () => {
    userMock.findOne.mockReturnValue(userQuery({ ...user, isActive: false }));

    const response = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'correct-password' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Invalid username or password' });
    expect(argon2Mock.verify).not.toHaveBeenCalled();
    expect(authSessionMock.create).not.toHaveBeenCalled();
  });

  it('returns the authenticated user without secrets from a valid session', async () => {
    const response = await request(app)
      .get('/api/auth/me')
      .set('Cookie', 'spider_sports_session=opaque-token');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      user: {
        id: user._id,
        username: 'admin',
        displayName: 'Store Admin',
        role: 'admin',
      },
    });
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    expect(JSON.stringify(response.body)).not.toContain('opaque-token');
  });

  it('rejects missing and expired sessions', async () => {
    const missingResponse = await request(app).get('/api/auth/me');
    expect(missingResponse.status).toBe(401);
    expect(missingResponse.body).toEqual({ error: 'Authentication required' });

    authSessionMock.findOne.mockReturnValue(sessionQuery(null));
    const expiredResponse = await request(app)
      .get('/api/auth/me')
      .set('Cookie', 'spider_sports_session=expired-token');
    expect(expiredResponse.status).toBe(401);
    expect(expiredResponse.body).toEqual({ error: 'Authentication required' });
  });

  it('revokes the session and clears the cookie on logout', async () => {
    const response = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', 'spider_sports_session=opaque-token');

    expect(response.status).toBe(204);
    expect(authSessionMock.deleteOne).toHaveBeenCalledWith({
      tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(response.headers['set-cookie'][0]).toMatch(/Max-Age=0/);
    expect(response.headers['set-cookie'][0]).toMatch(/HttpOnly/);
  });

  it('enforces rate limiting after 5 consecutive failed login attempts with HTTP 429 and Retry-After', async () => {
    userMock.findOne.mockReturnValue(userQuery(user));
    argon2Mock.verify.mockResolvedValue(false);

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const failedResponse = await request(app)
        .post('/api/auth/login')
        .send({ username: 'admin', password: 'wrong-password' });
      expect(failedResponse.status).toBe(401);
      expect(failedResponse.body).toEqual({ error: 'Invalid username or password' });
    }

    const rateLimitedResponse = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'wrong-password' });

    expect(rateLimitedResponse.status).toBe(429);
    expect(rateLimitedResponse.body).toEqual({
      error: 'Too many failed login attempts. Please try again later.',
    });
    expect(rateLimitedResponse.headers['retry-after']).toBeDefined();
    expect(Number(rateLimitedResponse.headers['retry-after'])).toBeGreaterThan(0);
    expect(rateLimitedResponse.headers['ratelimit-remaining']).toBe('0');
  });

  it('does not count successful logins towards the failure rate limit', async () => {
    userMock.findOne.mockReturnValue(userQuery(user));
    argon2Mock.verify.mockResolvedValue(true);

    for (let attempt = 1; attempt <= 6; attempt += 1) {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ username: 'admin', password: 'correct-password' });
      expect(response.status).toBe(200);
      expect(response.body.user).toBeDefined();
    }
  });
});
