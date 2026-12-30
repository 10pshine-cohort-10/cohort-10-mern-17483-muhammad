import { z } from 'zod';
import { AppError } from '../utils/errors.js';
import { normalizeEditorContent } from '../utils/editor-content.js';

export const noteBodyLimit = 100 * 1024;

export function requireEditableNoteSize({ title, contentJson }) {
  const update = { title, contentJson, status: 'archived', version: Number.MAX_SAFE_INTEGER - 1 };
  if (Buffer.byteLength(JSON.stringify(update)) > noteBodyLimit) {
    throw new AppError(413, 'NOTE_TOO_LARGE', 'The note is too large to save. Shorten its content and try again.');
  }
}

const status = z.enum(['active', 'archived']);
const title = z.string().trim().min(1).max(200);
const content = z.unknown().transform((value, context) => {
  try {
    return normalizeEditorContent(value);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    context.addIssue({ code: 'custom', message: 'Invalid notes editor content.' });
    return z.NEVER;
  }
});
const create = z.strictObject({ title, contentJson: content, status: status.optional() });
const update = z.strictObject({
  title: title.optional(),
  contentJson: content.optional(),
  status: status.optional(),
  version: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER - 1),
}).refine((value) => value.title !== undefined || value.contentJson !== undefined || value.status !== undefined);
const positiveInteger = (max) => z.string().regex(/^[1-9]\d{0,3}$/).transform(Number).pipe(z.number().max(max));
const pagination = z.strictObject({
  q: z.string().trim().max(100).optional(),
  status: status.optional(),
  sort: z.enum(['newest', 'oldest']).default('newest'),
  page: positiveInteger(1000).prefault('1'),
  limit: positiveInteger(50).prefault('20'),
});
const noteId = z.string().regex(/^[a-f0-9]{24}$/i);

function parse(schema, values, code, message) {
  const result = schema.safeParse(values);
  if (!result.success) throw new AppError(400, code, message);
  return result.data;
}

export function readNoteId(value) {
  return parse(noteId, value, 'INVALID_NOTE_ID', 'Provide a valid note ID.');
}

export function readPagination(query) {
  return parse(pagination, query, 'INVALID_PAGINATION', 'Provide valid pagination, search, and filter options.');
}

export function readNoteInput(body, editing = false) {
  const { contentJson, ...fields } = parse(editing ? update : create, body, 'INVALID_NOTE_INPUT',
    'Provide valid note fields and editor content.');
  return { ...fields, ...contentJson };
}
