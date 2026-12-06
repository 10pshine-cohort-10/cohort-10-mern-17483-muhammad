# Notes App architecture

## Backend foundation

`backend/src/server.js` validates the runtime configuration and starts the HTTP listener. `backend/src/app.js` builds the Express app independently so Supertest can exercise the same middleware and routes without booting the production entry point.

Pino HTTP assigns a request ID before routing and returns it in `X-Request-Id`. The request log includes the ID, method, matched route, HTTP status, and elapsed time. A failed route match logs a null route. Logs use route patterns declared by the app, so request URLs, headers, and body content stay out of log records. The global error handler sends short, stable error messages and logs unexpected failures with the same request ID.

`GET /api/health` reports whether the HTTP process can respond. Database readiness will be added when the MongoDB connection is introduced.

## Planned data flow

The React client will call the Express API through a same-origin proxy. Authenticated requests will pass through session and validation middleware before controllers hand off to services. Repositories will own MongoDB queries and apply the authenticated user's ID to note operations. Atlas startup, schemas, indexes, and repository tests belong to the persistence milestone. Socket.IO notifications will be emitted to the owner's room after writes commit.
