# API contract

## Health

`GET /api/health` returns HTTP 200 while MongoDB is connected, with `Cache-Control: no-store` and this JSON body.

```json
{"data":{"status":"ok"}}
```

If the database becomes unavailable after startup, the endpoint returns HTTP 503 with the standard error shape and `Cache-Control: no-store`.

## Request IDs

The API generates a UUID per request and returns it in `X-Request-Id`. Error bodies include the same ID in `error.requestId`.

## Authentication

| Method and path | Request | Successful response |
| --- | --- | --- |
| `POST /api/auth/register` | JSON with `email`, `password` (15–128 characters) and optional `displayName` | HTTP 201 with `data.user` |
| `POST /api/auth/login` | JSON with `email` and `password` | HTTP 200 with `data.user`, `data.csrfToken`, and a session cookie |
| `GET /api/auth/me` | Session cookie | HTTP 200 with `data.user` and `data.csrfToken` |
| `POST /api/auth/logout` | Session cookie and `X-CSRF-Token` from login or `me` | HTTP 204 and a cleared session cookie |

Send the exact configured `APP_ORIGIN` as the Origin on auth writes. The cookie is HttpOnly and SameSite=Lax. In production it is Secure and uses the `__Host-notes_session` name. Sessions expire after `SESSION_TTL_MINUTES` (default 1,440). The password hash and session token stay out of the JSON responses.

## Errors

If request parsing succeeds and no route matches, the API returns HTTP 404 with this shape. The request ID varies for each response.

```json
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Route not found.",
    "requestId": "ff9d9f93-f873-4e58-bb09-ad3b1a550926"
  }
}
```

| Status | Code | When it applies |
| --- | --- | --- |
| 400 | `INVALID_JSON` | The JSON body is malformed. |
| 400 | `INVALID_BODY` | The request body is incomplete or its length is invalid. |
| 400 | `INVALID_AUTH_INPUT` | The registration or login body is invalid. |
| 401 | `INVALID_CREDENTIALS` / `AUTHENTICATION_REQUIRED` | Login failed or an active session is required. |
| 403 | `INVALID_ORIGIN` / `INVALID_CSRF_TOKEN` | An origin or CSRF check failed. |
| 404 | `NOT_FOUND` | No route matches the request. |
| 409 | `EMAIL_CONFLICT` | The email is already registered. |
| 413 | `PAYLOAD_TOO_LARGE` | The JSON body exceeds 100 KiB. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | The JSON charset or content encoding is unsupported. |
| 429 | `AUTH_RATE_LIMIT` | Too many registration or login attempts from the same client IP. |
| 500 | `INTERNAL_ERROR` | An unexpected failure occurred. |
| 503 | `SERVICE_UNAVAILABLE` | The database connection is unavailable. |

Express applies the JSON parser to `/api` requests that reach it. The health check responds before parsing. Notes and file transfer endpoints will be documented as they are implemented.
