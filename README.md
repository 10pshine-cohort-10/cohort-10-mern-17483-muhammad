# Notes App

The Notes App backend provides an Express API with JSON request logs, a readiness endpoint, and a MongoDB persistence layer for users, sessions, and notes.

## Run locally

Use Node.js 24 LTS or Node.js 22.21 or newer. From the project root, run these commands in PowerShell.

```powershell
Set-Location backend
npm.cmd ci
npm.cmd test
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

If you already have a local `.env`, keep it. Set the Atlas URI in `.env` using the [database setup guide](docs/database.md), then run these commands from `backend`.

```powershell
npm.cmd run db:indexes
npm.cmd run dev
```

In a second terminal, check the running API.

```powershell
curl.exe -i http://localhost:3000/api/health
curl.exe -i http://localhost:3000/api/missing
```

The health check returns HTTP 200. The missing route returns HTTP 404. Look for `X-Request-Id` in both responses and match it to `reqId` in the server logs. Use `npm.cmd start` to run without watch mode.

## Configuration

Environment variables take precedence over values in `backend/.env`. The test suite starts its own disposable MongoDB replica set.

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | Runtime mode. Also accepts `test` and `production`. |
| `PORT` | `3000` | HTTP port from 1 to 65535. |
| `APP_ORIGIN` | `http://localhost:5173` | Browser origin reserved for the auth milestone. Use the scheme and host with an optional port, without a path or trailing slash. |
| `MONGODB_URI` | Required | MongoDB connection string. Keep it in your local environment. |
| `MONGODB_DB` | `notes_app_dev` | Database selected for the connection. |

See the [API contract](docs/api-contract.md) and [architecture](docs/architecture.md) for the current backend and the planned integration points.
