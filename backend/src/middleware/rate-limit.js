import { rateLimit } from 'express-rate-limit';
import { AppError } from '../utils/errors.js';

export function createAuthRateLimit() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler(_req, _res, next) {
      next(new AppError(429, 'AUTH_RATE_LIMIT', 'Too many authentication attempts. Try again later.'));
    },
  });
}
