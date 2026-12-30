# Notes App

A private notes workspace with an Express API, MongoDB Atlas, and a React editor. Sign in to create, format, archive, search, and back up your notes. Open the dashboard in a second tab to see updates to your account.

## Run locally

Use Node.js 24 LTS or Node.js 22.21 or newer. From the repo root, install dependencies and create a local backend environment file.

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix frontend ci
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Set `MONGODB_URI` and `MONGODB_DB` in `backend/.env` using the [Atlas setup guide](docs/database.md). Then run the backend.

```powershell
Set-Location backend
npm.cmd run db:indexes
npm.cmd run dev
```

In a separate terminal at the repo root, run the frontend.

```powershell
npm.cmd --prefix frontend run dev
```

Open [http://localhost:5173](http://localhost:5173) and create an account. The development frontend proxies API and WebSocket traffic to the backend on port 3000.

## Checks

```powershell
npm.cmd --prefix backend run coverage
npm.cmd --prefix frontend run coverage
npm.cmd --prefix frontend run build
```

Backend tests provision a disposable MongoDB replica set and use their own data. The first run may download the pinned MongoDB binary.

- [User guide](docs/user-guide.md)
- [Architecture](docs/architecture.md) and [API contract](docs/api-contract.md)
- [Production deployment](docs/deployment.md) and [security](docs/security.md)
- [Quality checks](docs/quality.md), [acceptance checklist](docs/acceptance-checklist.md), and [review log](docs/review-log.md)
