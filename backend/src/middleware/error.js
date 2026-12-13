import { AppError } from '../utils/errors.js';

const bodyErrors = new Map([
  ['entity.parse.failed', [400, 'INVALID_JSON', 'Request body must be valid JSON.']],
  ['request.aborted', [400, 'INVALID_BODY', 'Request body was interrupted.']],
  ['request.size.invalid', [400, 'INVALID_BODY', 'Request body size is invalid.']],
  ['entity.too.large', [413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds the size limit.']],
  ['charset.unsupported', [415, 'UNSUPPORTED_MEDIA_TYPE', 'Request body charset is unsupported.']],
  ['encoding.unsupported', [415, 'UNSUPPORTED_MEDIA_TYPE', 'Request body encoding is unsupported.']],
]);

function sendError(req, res, status, code, message) {
  return res.status(status).json({ error: { code, message, requestId: req.id } });
}

export function notFound(req, res) {
  return sendError(req, res, 404, 'NOT_FOUND', 'Route not found.');
}

export function handleError(error, req, res, next) {
  if (res.headersSent) {
    return next(new Error('Response failed after headers were sent.'));
  }

  const expectedError = bodyErrors.get(error?.type);
  if (expectedError) {
    return sendError(req, res, ...expectedError);
  }

  if (error instanceof AppError) {
    req.log.info({ code: error.code }, 'Request rejected');
    return sendError(req, res, error.status, error.code, error.message);
  }

  req.log.error({ code: 'INTERNAL_ERROR' }, 'Unhandled request error');
  return sendError(req, res, 500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
}
