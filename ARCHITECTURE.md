# Architecture

## Workspace map

- `apps/web` — Next.js API, Drizzle ORM schema, and Postgres access.
- `apps/extension` — WXT browser extension, retailer extraction, popup, and background worker.
- `packages/contracts` — shared TypeScript payloads, response types, and validation.

## Data model and deduplication

Postgres stores products in `products`, keyed uniquely by `(platform_id, product_id)` and upserted by that pair. `price_history` stores observations and is indexed by `(product_id, recorded_at DESC)`; `reported_issues` deduplicates extractor reports by fingerprint.

An ingestion writes the first observation, or a later snapshot when `deal_price` (effective price), `list_price`, stock status, or seller name changes. Unchanged observations are skipped until the 24-hour heartbeat is due. Price drops greater than the existing 15% anomaly threshold are rejected. Product metadata is updated through its unique-key upsert.

## API routes

- `POST /api/v1/ingest` — validate and ingest one product.
- `POST /api/v1/ingest/batch` — ingest up to 60 products and return counts and verdicts.
- `GET /api/v1/product/[platform]/[id]` — retrieve product intelligence and price history.
- `POST /api/v1/report` — create or reuse a deduplicated extractor issue.
- `GET /api/v1/stats` — return global product and snapshot counts.
- `GET /api/v1/export/daily` — authenticated daily CSV export to object storage.

## Extension messages and storage

The background worker handles `INGEST` (single product), `INGEST_BATCH`, `FETCH_PRODUCT_INTELLIGENCE`, `INSPECT_ACTIVE_TAB`, `TRIGGER_MANUAL_FETCH`, and `FETCH_GLOBAL_STATS`. It also accepts `CANCEL_PRODUCT_INTELLIGENCE` to abort an in-flight history request.

`browser.storage.local` contains `daam_user_contributions`, `daam_sync_status`, `daam_selectors_cache`, `daam_exclusions_cache`, and queued ingestion records under `daam:pending-ingestion:<platform>:<productId>`. Retry timestamps, last-sent debounce markers, and report memoization use `browser.storage.session`.
