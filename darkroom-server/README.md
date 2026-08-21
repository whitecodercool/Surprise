# Ghost Dark Room server

This service stores only end-to-end encrypted message envelopes. Room keys and plaintext never leave the clients.

## Run locally

```powershell
npm install
npm start
```

Environment variables:

- `HOST` (default `127.0.0.1`)
- `PORT` (default `8080`)
- `DARKROOM_DB_PATH` (default `./data/darkroom.sqlite`)

The server keeps room records, prunes encrypted messages after 30 days, supports cursor-based reconnect synchronization, limits history batches to 1,000 envelopes, and deduplicates retries by ciphertext hash.

For production, run this service behind the existing Tor onion service and map the onion virtual port to this server's local port. Back up the SQLite database if room continuity across host replacement is required.
