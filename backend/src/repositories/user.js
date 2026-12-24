function normalizeEmail(email) {
  if (typeof email !== 'string' || !email.trim()) throw new TypeError('Email is required.');
  return email.trim().toLowerCase();
}

export async function createUser(db, { email, passwordHash, displayName }, session) {
  let user;
  try {
    [user] = await db.models.User.create([
      { email: normalizeEmail(email), passwordHash, displayName },
    ], { session });
  } catch (error) {
    if (error.code !== 11000 || !error.keyPattern?.email) throw error;
    const conflict = new Error('Email already exists.');
    conflict.code = 'EMAIL_CONFLICT';
    throw conflict;
  }
  return { _id: user._id, email: user.email, displayName: user.displayName, createdAt: user.createdAt };
}

export function findUserForAuthentication(db, email) {
  return db.models.User.findOne({ email: normalizeEmail(email) }).select('+passwordHash').lean().exec();
}

export function findUserProfile(db, userId) {
  return db.models.User.findById(userId).select('email displayName createdAt').lean().exec();
}
