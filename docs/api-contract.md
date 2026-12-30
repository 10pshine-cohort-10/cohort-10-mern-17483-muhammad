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

The browser coordinates sign-in and sign-out across tabs with an origin-scoped lock. If the lock API is unavailable, it sends `keepCookie=1` on logout. Logout still revokes the session immediately. The response carries no cookie update that could overwrite a concurrent sign-in.

## Notes

All notes routes require a session cookie. Writes also require the configured `Origin` and the `X-CSRF-Token` from login or `me`. The browser sends this header on reads as well. When supplied, the token must match the session so a tab with an older session cannot read the account currently represented by the shared cookie.

| Method and path | Request | Successful response |
| --- | --- | --- |
| `GET /api/notes` | Optional `page` (1–1,000), `limit` (1–50), `q` (up to 100 characters), `status` (active or archived), and `sort` (newest or oldest) | HTTP 200 with summaries and `pagination: { page, limit, hasMore }` |
| `POST /api/notes` | JSON with `title`, `contentJson`, and optional `status` | HTTP 201 with the created note in `data` |
| `GET /api/notes/:id` | Note ID | HTTP 200 with the note in `data` |
| `PATCH /api/notes/:id` | Current integer `version` and at least one editable field | HTTP 200 with the updated note and its new version in `data` |
| `DELETE /api/notes/:id` | Note ID | HTTP 204 |
| `GET /api/notes/export` | Session cookie | HTTP 200 with a version 1 backup in `data` |
| `POST /api/notes/import` | Version 1 backup and CSRF token | HTTP 201 with `data.count` |

Summaries include `id`, `title`, `status`, `version`, `createdAt`, and `updatedAt`. Detail responses also include `contentJson`. The list defaults to page 1, 20 results, and newest updated first. IDs break timestamp ties in the selected direction. Search matches literal text in titles or derived plain text. The server derives ownership from the session and returns HTTP 404 for both missing and foreign notes.

Titles are 1–200 characters after trimming. Status is `active` (the default) or `archived`. Send editor JSON with a `doc` root. The accepted content includes paragraphs, headings, lists, quotes, code blocks, horizontal rules, text, and hard breaks. Supported marks include bold, italic, strike, code, underline, and HTTP(S) links. The server normalizes links and derives searchable plain text from the accepted document.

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
| 400 | `INVALID_NOTE_INPUT` / `INVALID_NOTE_ID` / `INVALID_PAGINATION` | A notes payload, ID, or pagination parameter is invalid. |
| 401 | `INVALID_CREDENTIALS` / `AUTHENTICATION_REQUIRED` | Login failed or an active session is required. |
| 403 | `INVALID_ORIGIN` / `INVALID_CSRF_TOKEN` | An origin or CSRF check failed. |
| 404 | `NOT_FOUND` | No route matches the request. |
| 404 | `NOTE_NOT_FOUND` | The note is missing or belongs to another account. |
| 409 | `EMAIL_CONFLICT` | The email is already registered. |
| 409 | `NOTE_VERSION_CONFLICT` | The supplied version is stale. Reload the note before editing. |
| 409 | `BACKUP_NOTE_INVALID` | A saved note must be corrected before a restorable backup can be exported. |
| 409 | `IMPORT_KEY_CONFLICT` | The same import key was used with different content. |
| 413 | `PAYLOAD_TOO_LARGE` | The JSON body exceeds the route limit. |
| 413 | `NOTE_TOO_LARGE` | The normalized note exceeds the editor's save limit. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | The JSON charset or content encoding is unsupported. |
| 429 | `AUTH_RATE_LIMIT` | Too many registration or login attempts from the same client IP. |
| 500 | `INTERNAL_ERROR` | An unexpected failure occurred. |
| 503 | `SERVICE_UNAVAILABLE` | The database connection is unavailable. |

Backups use `{ "version": 1, "notes": [...] }`. Each note contains only its title, status, and editor document. The limit is 100 notes or 1 MiB for either direction, and each note must fit in an ordinary 100 KiB save request. The import route checks the session, origin, and CSRF token before parsing the archive. Send a UUIDv4 in `Idempotency-Key` and reuse it when retrying the same import to receive the original count without duplicating notes. The browser saves the pending key and a backup fingerprint so the same account can retry after reload. It removes the pending record when the server confirms the import.
