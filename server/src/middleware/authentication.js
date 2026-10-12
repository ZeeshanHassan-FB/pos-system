import AuthSession from '../models/AuthSession.js';
import User from '../models/User.js';
import { cookieName, hashToken, parseCookies } from '../auth/session.js';

export async function loadAuthenticatedUser(request) {
  const token = parseCookies(request.headers.cookie)[cookieName];
  if (!token) return null;

  const session = await AuthSession.findOne({
    tokenHash: hashToken(token),
    expiresAt: { $gt: new Date() },
  }).lean();
  if (!session) return null;

  return User.findOne({ _id: session.userId, isActive: true }).lean();
}

export async function requireAuthentication(request, response, next) {
  try {
    const user = await loadAuthenticatedUser(request);
    if (!user) return response.status(401).json({ error: 'Authentication required' });
    request.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireRoles(...roles) {
  return (request, response, next) => {
    if (!request.user || !roles.includes(request.user.role)) {
      return response.status(403).json({ error: 'Insufficient permissions' });
    }
    return next();
  };
}
