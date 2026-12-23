# Security

The production server applies Helmet headers to the frontend and API. Scripts, fetch requests, and form actions are limited to the app origin. The editor uses inline styles for its editing surface. Framing is disabled, and the server sends HSTS for the app host.

Authentication and note writes require the exact configured `APP_ORIGIN`. Authenticated writes also require the session’s CSRF token. Login and registration share a limit of 20 requests per client IP per 15 minutes on each backend instance. Production cookies are `Secure`, `HttpOnly`, and `SameSite=Lax`.

The API caps JSON request bodies at 100 KiB, with a 1 MiB limit for backup imports. It rejects compressed request bodies and validates editor documents before storage. The browser renders them through TipTap’s schema and accepts only HTTP and HTTPS links without embedded credentials.

Request logs record a generated request ID, method, route pattern, status, and duration. Structured redaction covers credential fields and request headers, bodies, and query data. Unexpected errors return a generic message with the request ID.

MongoDB’s TTL index removes expired sessions. The API checks session expiry on every authenticated request, and production startup checks that the TTL index exists.

The security milestone’s `npm audit` runs reported zero known vulnerabilities in both lockfiles.

See [Helmet’s header reference](https://helmet.js.org/) and the [Express proxy guide](https://expressjs.com/en/guide/behind-proxies/).
