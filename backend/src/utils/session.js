import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const tokenFormat = /^[A-Za-z0-9_-]{43}$/;

export function newToken() {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function validCsrfToken(provided, expected) {
  if (typeof provided !== 'string' || !tokenFormat.test(provided)
    || typeof expected !== 'string' || !tokenFormat.test(expected)) return false;
  return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}

export function sessionCookies(secure) {
  const name = secure ? '__Host-notes_session' : 'notes_session';
  const options = { httpOnly: true, secure, sameSite: 'lax', path: '/' };

  return {
    read(req) {
      const token = req.cookies?.[name];
      return typeof token === 'string' && tokenFormat.test(token) ? token : null;
    },
    set(res, token, expiresAt) {
      res.cookie(name, token, { ...options, expires: expiresAt });
    },
    clear(res) {
      res.clearCookie(name, options);
    },
  };
}
