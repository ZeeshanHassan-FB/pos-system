import { MemoryStore, rateLimit } from 'express-rate-limit';

const configuredWindowMs = Number(process.env.LOGIN_RATE_LIMIT_WINDOW_MS);
const windowMs = Number.isInteger(configuredWindowMs) && configuredWindowMs > 0
  ? configuredWindowMs
  : 15 * 60 * 1000;

const configuredMax = Number(process.env.LOGIN_RATE_LIMIT_MAX);
const limit = Number.isInteger(configuredMax) && configuredMax > 0
  ? configuredMax
  : 5;

const loginRateLimitStore = new MemoryStore();

const loginRateLimiter = rateLimit({
  windowMs,
  limit,
  skipSuccessfulRequests: true,
  store: loginRateLimitStore,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_request, response, _next, options) => {
    response.status(options.statusCode).json({
      error: 'Too many failed login attempts. Please try again later.',
    });
  },
});

loginRateLimiter.resetStore = () => loginRateLimitStore.resetAll();

export { loginRateLimiter, loginRateLimitStore };

