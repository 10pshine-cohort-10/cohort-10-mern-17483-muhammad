# Notes App architecture

## Backend foundation

`backend/src/server.js` validates the runtime configuration and starts the HTTP listener. `backend/src/app.js` builds the Express app independently so Supertest can exercise the same middleware and routes without booting the production entry point.

Pino HTTP assigns a request ID before routing and returns it in `X-Request-Id`. The request log includes the ID, method, matched route, HTTP status, and elapsed time. A failed route match logs a null route. Logs use route patterns declared by the app, so request URLs, headers, and body content stay out of log records. The global error handler sends short, stable error messages and logs unexpected failures with the same request ID.

`GET /api/health` returns HTTP 200 while MongoDB is connected and 503 during database outages or shutdown.

## Application flow

The React client calls the Express API through a same-origin proxy. Authenticated requests pass through session and validation middleware before controllers hand off to services. Repositories own MongoDB queries and scope note operations to the authenticated account.

Socket.IO accepts WebSocket upgrades from the configured browser origin and reads the same HttpOnly session cookie. Each connected tab joins an owner room derived from the stored session. Writes emit an action and, for individual notes, the note ID and version after the database operation completes. Dashboards refetch through the REST API after an event or reconnection. Logout and login rotation disconnect sockets for the revoked session. Expiry disconnects a socket when its session ends.
