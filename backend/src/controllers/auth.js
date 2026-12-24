import { registerUser, sessionProfile, signIn, signOut } from '../services/auth.js';
import { hashSessionToken } from '../utils/session.js';

export function authController(db, cookies, ttlMinutes, disconnectSession = () => {}) {
  return {
    async register(req, res) {
      const user = await registerUser(db, req.authInput);
      req.log.info({ event: 'auth.register', userId: user.id }, 'Account registered');
      return res.status(201).json({ data: { user } });
    },
    async login(req, res) {
      const previous = cookies.read(req);
      const { user, token, csrfToken, expiresAt } = await signIn(db, req.authInput, previous, ttlMinutes);
      if (previous) disconnectSession(hashSessionToken(previous));
      cookies.set(res, token, expiresAt);
      req.log.info({ event: 'auth.login', userId: user.id }, 'Session started');
      return res.status(200).json({ data: { user, csrfToken } });
    },
    async me(req, res) {
      return res.status(200).json({ data: await sessionProfile(db, req.auth) });
    },
    async logout(req, res) {
      await signOut(db, req.auth.tokenHash);
      disconnectSession(req.auth.tokenHash);
      if (req.query.keepCookie !== '1') cookies.clear(res);
      req.log.info({ event: 'auth.logout', userId: req.auth.userId }, 'Session revoked');
      return res.status(204).end();
    },
  };
}
