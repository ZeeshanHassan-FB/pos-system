import express from 'express';
import argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import User from '../models/User.js';
import AuthSession from '../models/AuthSession.js';
import { cookieName, hashToken, parseCookies } from '../auth/session.js';
import { loadAuthenticatedUser } from '../middleware/authentication.js';
import { loginRateLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();
const configuredSessionLifetime = Number(process.env.SESSION_TTL_SECONDS);
const sessionLifetimeSeconds = Number.isInteger(configuredSessionLifetime) &&
  configuredSessionLifetime > 0
  ? configuredSessionLifetime
  : 8 * 60 * 60;
const cookieSecure = process.env.AUTH_COOKIE_SECURE === 'true' ||
  (process.env.NODE_ENV || '').toLowerCase() === 'production';
const cookieSameSite = process.env.AUTH_COOKIE_SAMESITE || 'Lax';
const invalidLoginMessage = 'Invalid username or password';
const invalidSessionMessage = 'Authentication required';

function normalizeUsername(username) {
  return typeof username === 'string' ? username.trim().toLowerCase() : '';
}

function safeUser(user) {
  return {
    id: String(user._id),
    username: user.username,
    displayName: user.displayName,
    role: user.role,
  };
}

function serializeCookie(name, value, options = {}) {
  const parts = [`${encodeURIComponent(name)}=${encodeURIComponent(value)}`];
  if (options.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`);
  if (options.expires) parts.push(`Expires=${options.expires.toUTCString()}`);
  if (options.httpOnly) parts.push('HttpOnly');
  if (options.secure) parts.push('Secure');
  if (options.sameSite) parts.push(`SameSite=${options.sameSite}`);
  parts.push('Path=/');
  return parts.join('; ');
}

function setSessionCookie(response, token) {
  response.setHeader('Set-Cookie', serializeCookie(cookieName, token, {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: cookieSameSite,
    maxAge: sessionLifetimeSeconds,
  }));
}

function clearSessionCookie(response) {
  response.setHeader('Set-Cookie', serializeCookie(cookieName, '', {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: cookieSameSite,
    maxAge: 0,
    expires: new Date(0),
  }));
}

router.post('/login', loginRateLimiter, async (request, response, next) => {
  const username = normalizeUsername(request.body?.username);
  const password = request.body?.password;
  if (!username || typeof password !== 'string' || !password) {
    return response.status(401).json({ error: invalidLoginMessage });
  }

  try {
    const user = await User.findOne({ username }).select('+passwordHash').lean();
    let passwordValid = false;
    if (user?.isActive) {
      try {
        passwordValid = await argon2.verify(user.passwordHash, password);
      } catch {
        passwordValid = false;
      }
    }
    if (!user || !user.isActive || !passwordValid) {
      return response.status(401).json({ error: invalidLoginMessage });
    }

    const token = randomBytes(32).toString('base64url');
    await AuthSession.create({
      userId: user._id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + sessionLifetimeSeconds * 1000),
    });
    setSessionCookie(response, token);
    return response.json({ user: safeUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.post('/logout', async (request, response, next) => {
  try {
    const token = parseCookies(request.headers.cookie)[cookieName];
    if (token) await AuthSession.deleteOne({ tokenHash: hashToken(token) });
    clearSessionCookie(response);
    return response.status(204).send();
  } catch (error) {
    return next(error);
  }
});

router.get('/me', async (request, response, next) => {
  try {
    const user = await loadAuthenticatedUser(request);
    if (!user) return response.status(401).json({ error: invalidSessionMessage });
    return response.json({ user: safeUser(user) });
  } catch (error) {
    return next(error);
  }
});

export { normalizeUsername, safeUser };
export default router;
