# MongoDB persistence

## Configure a development Atlas database

1. Deploy a development cluster and add the backend's public IP to the Atlas access list.
2. Create a database user with `readWrite` on `notes_app_dev`. With collection-scoped privileges, grant access to `users`, `sessions`, and `notes`.
3. Copy the Node.js driver URI into `backend/.env` as `MONGODB_URI`. Replace any credential placeholders, including their angle brackets. Percent-encode reserved characters in the credentials. Set `MONGODB_DB=notes_app_dev` and keep the file local.
4. From `backend`, install dependencies, initialize indexes, then start the API.

```powershell
npm.cmd ci
npm.cmd run db:indexes
npm.cmd run db:indexes
npm.cmd start
```

The index command is safe to rerun and creates missing indexes. Check `GET /api/health` for HTTP 200 and inspect the three collections and their indexes in Atlas. Use synthetic records in the development database for manual smoke checks. When Atlas rejects index creation, verify the database user's permissions on all three collections.

## Models and indexes

| Collection | Indexes |
| --- | --- |
| `users` | Unique normalized email |
| `sessions` | Unique token hash, TTL on `expiresAt`, and a user ID lookup |
| `notes` | User ID plus descending update time and ID, with a second index for status-filtered queries |

The API waits for a database connection before listening. Index creation is explicit. Session lookups enforce expiry immediately, while the TTL index removes expired records asynchronously. Note repositories enforce the owner ID in reads, updates, and deletes. Updates check the expected version and distinguish a stale version from a missing note. Future authentication code supplies the owner ID from the session.

The transaction helper uses the shared Mongoose connection and passes its session to repository operations. Run writes sequentially inside the transaction and send notifications after it commits. The backend tests use a disposable replica set with a pinned MongoDB binary. On the first run, the test runner downloads the binary.
