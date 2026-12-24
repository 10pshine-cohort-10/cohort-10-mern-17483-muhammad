import cookieParser from 'cookie-parser';
import { Router } from 'express';
import { authController } from '../controllers/auth.js';
import { requireAuth } from '../middleware/auth.js';
import { requireAppOrigin, requireCsrf } from '../middleware/csrf.js';
import { createAuthRateLimit } from '../middleware/rate-limit.js';
import { sessionCookies } from '../utils/session.js';
import { validateLogin, validateRegistration } from '../validators/auth.js';

export function createAuthRouter(db, config, disconnectSession) {
  const router = Router();
  const cookies = sessionCookies(config.NODE_ENV === 'production');
  const controller = authController(db, cookies, config.SESSION_TTL_MINUTES, disconnectSession);
  const authenticate = requireAuth(db, cookies);
  const limit = createAuthRateLimit();

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.use(requireAppOrigin(config.APP_ORIGIN), cookieParser());
  router.post('/register', limit, validateRegistration, controller.register);
  router.post('/login', limit, validateLogin, controller.login);
  router.get('/me', authenticate, controller.me);
  router.post('/logout', authenticate, requireCsrf, controller.logout);
  return router;
}
