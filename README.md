# Notes App

This first milestone sets up the Express API. It includes startup configuration validation, JSON request logs, a health endpoint, and a common error response. It runs locally without a database. MongoDB Atlas persistence is the next milestone.

## Run locally

Use Node.js 24 LTS or Node.js 22.21 or newer. From the project root, run these commands in PowerShell.

```powershell
Set-Location backend
npm.cmd ci
npm.cmd test
npm.cmd run dev
```

In a second terminal, check the running API.

```powershell
curl.exe -i http://localhost:3000/api/health
curl.exe -i http://localhost:3000/api/missing
```

The health check returns HTTP 200. The missing route returns HTTP 404. Look for `X-Request-Id` in both responses and match it to `reqId` in the server logs. Use `npm.cmd start` to run without watch mode.

## Configuration

The defaults work for local development. To override them, set environment variables or copy `backend/.env.example` to `backend/.env` and edit the copy. Environment variables take precedence over values in `.env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | Runtime mode. Also accepts `test` and `production`. |
| `PORT` | `3000` | HTTP port from 1 to 65535. |
| `APP_ORIGIN` | `http://localhost:5173` | Browser origin reserved for the auth milestone. Use the scheme and host with an optional port, without a path or trailing slash. |

See the [API contract](docs/api-contract.md) and [architecture](docs/architecture.md) for the current backend and the planned integration points.
