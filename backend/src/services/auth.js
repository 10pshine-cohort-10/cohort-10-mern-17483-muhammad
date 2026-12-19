import { randomBytes } from 'node:crypto';
import { argon2id, hash, verify } from 'argon2';
import { runTransaction } from '../db/transaction.js';
import { createSession, revokeSession } from '../repositories/session.js';
import { createUser, findUserForAuthentication, findUserProfile } from '../repositories/user.js';
import { AppError, authenticationRequired } from '../utils/errors.js';
import { hashSessionToken, newToken } from '../utils/session.js';

const passwordOptions = { type: argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 };
const dummyPasswordHash = await hash(randomBytes(32), passwordOptions);

function publicProfile(user) {
  return { id: user._id, email: user.email, displayName: user.displayName ?? null, createdAt: user.createdAt };
}

export async function registerUser(db, { email, password, displayName }) {
  const passwordHash = await hash(password, passwordOptions);
  try {
    return publicProfile(await createUser(db, { email, passwordHash, displayName }));
  } catch (error) {
    if (error.code !== 'EMAIL_CONFLICT') throw error;
    throw new AppError(409, 'EMAIL_CONFLICT', 'An account already exists for this email.');
  }
}

export async function signIn(db, { email, password }, previousToken, ttlMinutes) {
  const user = await findUserForAuthentication(db, email);
  const matches = await verify(user?.passwordHash ?? dummyPasswordHash, password);
  if (!user || !matches) throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');

  const token = newToken();
  const csrfToken = newToken();
  const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);
  const record = { tokenHash: hashSessionToken(token), userId: user._id, csrfToken, expiresAt };
  if (previousToken) {
    await runTransaction(db, async (session) => {
      await revokeSession(db, hashSessionToken(previousToken), session);
      await createSession(db, record, session);
    });
  } else {
    await createSession(db, record);
  }
  return { user: publicProfile(user), token, csrfToken, expiresAt };
}

export async function sessionProfile(db, { userId, csrfToken }) {
  const user = await findUserProfile(db, userId);
  if (!user) throw authenticationRequired();
  return { user: publicProfile(user), csrfToken };
}

export async function signOut(db, tokenHash) {
  await revokeSession(db, tokenHash);
}
