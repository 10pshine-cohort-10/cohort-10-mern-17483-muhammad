import { randomUUID } from 'node:crypto';
import pino from 'pino';
import pinoHttp from 'pino-http';

export function createLogger(destination) {
  return pino({
    redact: {
      paths: [
        'password', 'passwordHash', 'token', 'tokenHash', 'csrfToken', 'MONGODB_URI',
        'headers.*', 'req.headers.*', 'res.headers.*', 'req.body', 'req.query',
      ],
      remove: true,
    },
  }, destination);
}

function requestFields(req, res, { responseTime }) {
  return {
    method: req.method,
    route: req.route?.path ?? null,
    statusCode: res.headersSent ? res.statusCode : null,
    responseTime,
  };
}

export function requestLogger(logger) {
  return pinoHttp({
    logger,
    quietReqLogger: true,
    quietResLogger: true,
    genReqId(req, res) {
      const requestId = randomUUID();
      res.setHeader('X-Request-Id', requestId);
      return requestId;
    },
    customSuccessObject: requestFields,
    customErrorObject: (req, res, _error, fields) => requestFields(req, res, fields),
    customLogLevel: (_req, res, error) => {
      if (error || res.statusCode >= 500) return 'error';
      if (!res.writableFinished) return 'warn';
      return 'info';
    },
    customSuccessMessage: (_req, res) => res.writableFinished ? 'Request completed' : 'Request interrupted',
    customErrorMessage: () => 'Request failed',
  });
}
