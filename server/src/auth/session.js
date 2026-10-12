import { createHash } from 'node:crypto';

export const cookieName = process.env.SESSION_COOKIE_NAME || 'spider_sports_session';

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function parseCookies(header = '') {
  return Object.fromEntries(
    header.split(';').map((part) => part.trim().split('=').map(decodeURIComponent))
      .filter(([name, value]) => name && value !== undefined),
  );
}
