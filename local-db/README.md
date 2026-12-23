# Local Trial Database (`local-db/`)

This directory stores the local zero-config SQLite database and live CSV mirror used by the Next.js WebApp (`frontend/`) and WXT Chrome extension (`apps/extension/`). Generated runtime files (`*.db`, `*.db-wal`, `*.db-shm`, `*.csv`, `*.tmp`) are gitignored.

## Initialize / Seed

Requires Node.js >= 22.5 (tested on Node 24 with built-in `node:sqlite`). From the repo root:

```bash
node local-db/seed.mjs
```

This idempotently creates and populates:

- `local-db/daam-trial.db` — SQLite database (`products`, `price_snapshots`, `user_settings`)
- `local-db/daam-live-data.csv` — Atomic live CSV mirror updated on seed and whenever `/api/products/ingest` or `/api/v1/ingest*` writes changes

To wipe and re-seed sample Indian marketplace data (20 products, 360 1Y snapshots):

```bash
node local-db/seed.mjs --reset
```

## Windows File Lock Fallback

If Excel or another viewer holds `daam-live-data.csv` open during ingestion, the server retries briefly and then writes the full snapshot to `local-db/daam-live-data-latest.csv` while logging a `[DAAM CSV WARNING]` message (SQLite writes still succeed).

## Optional Environment Overrides

By default, both `seed.mjs` and `frontend/src/lib/server/sqliteDb.ts` resolve paths relative to the repository root (`<repo-root>/local-db/`), regardless of whether commands run from the repo root or `frontend/`.

- `DAAM_LOCAL_DB_DIR` — Override the directory containing `daam-trial.db`, `daam-live-data.csv`, and `daam-live-data-latest.csv`
- `DAAM_SQLITE_PATH` (or `DAAM_LOCAL_DB_PATH`) — Override the exact SQLite DB file path
- `DAAM_CSV_PATH` (or `DAAM_LOCAL_CSV_PATH`) — Override the exact CSV mirror file path
