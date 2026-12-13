import { isObjectIdOrHexString } from 'mongoose';

function checkedTokenHash(tokenHash) {
  if (typeof tokenHash !== 'string' || !tokenHash) throw new TypeError('Invalid session token hash.');
  return tokenHash;
}

export async function createSession(db, { tokenHash, userId, csrfToken, expiresAt }, session) {
  if (!isObjectIdOrHexString(userId)) throw new TypeError('Invalid user ID.');
  if (!await db.models.User.exists({ _id: userId }).session(session ?? null)) {
    throw new Error('Session owner does not exist.');
  }
  const [record] = await db.models.Session.create([
    { tokenHash: checkedTokenHash(tokenHash), userId, csrfToken, expiresAt },
  ], { session });
  return record._id;
}

export function findActiveSession(db, tokenHash) {
  return db.models.Session.findOne({
    tokenHash: checkedTokenHash(tokenHash),
    expiresAt: { $gt: new Date() },
  }).select('userId expiresAt +csrfToken').lean().exec();
}

export function revokeSession(db, tokenHash, session) {
  return db.models.Session.deleteOne({ tokenHash: checkedTokenHash(tokenHash) }).session(session ?? null).exec();
}
