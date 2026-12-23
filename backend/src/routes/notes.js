import cookieParser from 'cookie-parser';
import { Router } from 'express';
import { notesController } from '../controllers/notes.js';
import { requireAuth } from '../middleware/auth.js';
import { requireAppOrigin, requireCsrf } from '../middleware/csrf.js';
import { sessionCookies } from '../utils/session.js';

export function createNotesRouter(db, config, notify) {
  const router = Router();
  const controller = notesController(db, notify);
  const authenticate = requireAuth(db, sessionCookies(config.NODE_ENV === 'production'));

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.use(requireAppOrigin(config.APP_ORIGIN), cookieParser(), authenticate);
  router.use((req, res, next) => {
    // Browser reads bind the shared cookie to the session known by this tab.
    if (['GET', 'HEAD'].includes(req.method) && req.get('X-CSRF-Token') !== undefined) {
      return requireCsrf(req, res, next);
    }
    return next();
  });
  router.get('/', controller.list);
  router.post('/', requireCsrf, controller.create);
  router.get('/export', controller.export);
  router.post('/import', requireCsrf, controller.import);
  router.get('/:id', controller.read);
  router.patch('/:id', requireCsrf, controller.update);
  router.delete('/:id', requireCsrf, controller.delete);
  return router;
}
