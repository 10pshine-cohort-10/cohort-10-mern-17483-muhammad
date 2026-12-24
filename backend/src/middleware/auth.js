import { findActiveSession } from '../repositories/session.js';
import { authenticationRequired } from '../utils/errors.js';
import { hashSessionToken } from '../utils/session.js';

export function requireAuth(db, cookies) {
  return async (req, _res, next) => {
    const token = cookies.read(req);
    if (!token) throw authenticationRequired();

    const tokenHash = hashSessionToken(token);
    const session = await findActiveSession(db, tokenHash);
    if (!session) throw authenticationRequired();

    req.auth = { userId: session.userId, csrfToken: session.csrfToken, tokenHash };
    next();
  };
}
