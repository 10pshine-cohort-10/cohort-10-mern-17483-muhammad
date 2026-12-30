# Production deployment

Use Node.js 24 LTS or 22.21 or newer. Keep the public frontend and API on one HTTPS origin. Terminate TLS at the reverse proxy and route all paths to Express. Express serves the built frontend and the `/api` endpoints.

From the project root, install dependencies and build the frontend.

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
npm.cmd --prefix backend ci --omit=dev
```

Set the backend environment on the host. See [database setup](database.md) for the Atlas connection.

| Variable | Production value |
| --- | --- |
| `NODE_ENV` | `production` |
| `APP_ORIGIN` | Exact public origin, such as `https://notes.example` |
| `PORT` | Internal HTTP port, `3000` by default |
| `TRUST_PROXY` | Comma-separated IP addresses of the trusted reverse proxies. Leave empty when no forwarded headers are needed. |
| `MONGODB_URI`, `MONGODB_DB` | Deployment Atlas connection and database |
| `SESSION_TTL_MINUTES` | `1440` by default |

Keep the Express listener private to the proxy. Configure the proxy to set forwarding headers from the connection and discard client-supplied forwarding values. Forward WebSocket upgrades on `/socket.io/`. Use one backend instance for live updates and auth rate limits unless a shared Socket.IO adapter and shared rate-limit store are configured.

Create the MongoDB indexes and the import receipt collection before starting the app.

```powershell
npm.cmd --prefix backend run db:indexes
npm.cmd --prefix backend start
```

Check `/api/health` over HTTPS before routing traffic. Use SIGTERM to stop the app. It closes the listener, drains active requests, and closes MongoDB, with a ten-second shutdown deadline.
