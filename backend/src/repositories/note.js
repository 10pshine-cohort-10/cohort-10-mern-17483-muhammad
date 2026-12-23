import { isObjectIdOrHexString } from 'mongoose';

function ownerFilter(userId) {
  if (!isObjectIdOrHexString(userId)) throw new TypeError('Invalid user ID.');
  return { userId };
}

function noteFilter(userId, noteId) {
  if (!isObjectIdOrHexString(noteId)) throw new TypeError('Invalid note ID.');
  return { ...ownerFilter(userId), _id: noteId };
}

export async function createNote(db, userId, { title, contentJson, contentText, status }, session) {
  const owner = ownerFilter(userId);
  if (!await db.models.User.exists({ _id: owner.userId }).session(session ?? null)) {
    throw new Error('Note owner does not exist.');
  }
  const [note] = await db.models.Note.create([{ ...owner, title, contentJson, contentText, status }], { session });
  return note.toObject();
}

export function findNote(db, userId, noteId, session) {
  return db.models.Note.findOne(noteFilter(userId, noteId)).session(session ?? null).lean().exec();
}

export function listNotes(db, userId, { page, limit, q, status, sort }) {
  const filter = ownerFilter(userId);
  if (status) filter.status = status;
  if (q) {
    const literal = new RegExp(q.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: literal }, { contentText: literal }];
  }
  const direction = sort === 'oldest' ? 1 : -1;
  return db.models.Note.find(filter)
    .select('title status version createdAt updatedAt')
    .sort({ updatedAt: direction, _id: direction })
    .skip((page - 1) * limit)
    .limit(limit + 1)
    .lean().exec();
}

export function listExportNotes(db, userId, limit) {
  return db.models.Note.find(ownerFilter(userId)).select('title status contentJson -_id')
    .sort({ updatedAt: -1, _id: -1 }).limit(limit).lean().exec();
}

export async function insertImportedNotes(db, userId, notes, session) {
  const owner = ownerFilter(userId);
  if (!await db.models.User.exists({ _id: owner.userId }).session(session)) {
    throw new Error('Note owner does not exist.');
  }
  await db.models.Note.insertMany(notes.map((note) => ({ ...note, ...owner })), { session });
}

export async function updateNote(db, userId, noteId, version, patch, session) {
  const filter = noteFilter(userId, noteId);
  if (!Number.isSafeInteger(version) || version < 0 || version === Number.MAX_SAFE_INTEGER) {
    throw new TypeError('Invalid note version.');
  }
  const changes = {};
  for (const key of ['title', 'contentJson', 'contentText', 'status']) {
    if (Object.hasOwn(patch, key) && patch[key] !== undefined) changes[key] = patch[key];
  }
  if (!Object.keys(changes).length) throw new TypeError('No editable fields provided.');

  const note = await db.models.Note.findOneAndUpdate(
    { ...filter, version },
    { $set: changes, $inc: { version: 1 } },
    { returnDocument: 'after', runValidators: true, session },
  ).lean().exec();
  if (note) return { status: 'updated', note };

  const exists = await db.models.Note.exists(filter).session(session ?? null);
  return { status: exists ? 'conflict' : 'not_found' };
}

export function deleteNote(db, userId, noteId, session) {
  return db.models.Note.deleteOne(noteFilter(userId, noteId)).session(session ?? null).exec();
}
