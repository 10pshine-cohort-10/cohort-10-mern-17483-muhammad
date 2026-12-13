# API contract

## Health

`GET /api/health` returns HTTP 200 while MongoDB is connected, with `Cache-Control: no-store` and this JSON body.

```json
{"data":{"status":"ok"}}
```

If the database becomes unavailable after startup, the endpoint returns HTTP 503 with the standard error shape and `Cache-Control: no-store`.

## Request IDs

The API generates a UUID per request and returns it in `X-Request-Id`. Error bodies include the same ID in `error.requestId`.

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
| 404 | `NOT_FOUND` | No route matches the request. |
| 413 | `PAYLOAD_TOO_LARGE` | The JSON body exceeds 100 KiB. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | The JSON charset or content encoding is unsupported. |
| 500 | `INTERNAL_ERROR` | An unexpected failure occurred. |
| 503 | `SERVICE_UNAVAILABLE` | The database connection is unavailable. |

Express applies the JSON parser to `/api` requests that reach it. The health check responds before parsing. Auth, notes, and file transfer endpoints will be documented as they are implemented.
