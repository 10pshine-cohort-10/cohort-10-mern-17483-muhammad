export async function verifySessionCleanup(db) {
  const indexes = await db.models.Session.listIndexes();
  const ttl = indexes.find(({ key, expireAfterSeconds, partialFilterExpression }) =>
    Object.keys(key).length === 1 && key.expiresAt === 1 && expireAfterSeconds === 0 && !partialFilterExpression);
  if (!ttl) throw new Error('The session expiry index is missing.');
}
