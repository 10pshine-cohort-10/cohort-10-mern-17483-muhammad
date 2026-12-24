import { AppError } from '../utils/errors.js';
import { validCsrfToken } from '../utils/session.js';

export function requireAppOrigin(origin) {
  return (req, _res, next) => {
    const incoming = req.get('Origin');
    const reading = req.method === 'GET' || req.method === 'HEAD';
    if (incoming === origin || (reading && incoming === undefined)) return next();
    throw new AppError(403, 'INVALID_ORIGIN', 'Request origin is not allowed.');
  };
}

export function requireCsrf(req, _res, next) {
  if (!validCsrfToken(req.get('X-CSRF-Token'), req.auth.csrfToken)) {
    throw new AppError(403, 'INVALID_CSRF_TOKEN', 'A valid CSRF token is required.');
  }
  next();
}
