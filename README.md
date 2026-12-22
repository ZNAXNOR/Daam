# Daam

> **Open-source price intelligence, fake-discount detector, and crowdsourced shopping data collective.**

Daam is a lightweight, privacy-first browser extension and open-data platform that reveals instantly whether an e-commerce discount is genuine or an artificial pre-sale price hike—without bloated charts, intrusive popups, or affiliate cookie hijacking.

---

## Core Pillars

### **3-Layer "Onion" UI (Material Design 3):**

- **Layer 1 (Inline M3 Chip):** A featherlight 32px badge beneath the product price with an objective verdict (`🟢 True Deal · 22% below 90d avg`, `🔴 List Price Inflated`, or `🌱 First Explorer`).
- **Layer 2 (Quick Popover):** Click or hover to view a zero-dependency SVG sparkline, True Effective Price (including on-page coupons), and seller check.
- **Layer 3 (Daam Web Hub):** Full multi-year interactive charts, variant tables, price-drop alerts, and raw CSV/Parquet open-data downloads.

### **100% Privacy-First & Zero Login:**

No account required, zero personal browsing history tracked, and URL tracking parameters stripped client-side.

### **Crowdsourced & Open Data:**

Powered by passive community browsing and 64-bit client-side perceptual image hashing (`dHash`) to catch relisted and white-label duplicate items across stores.

---

## AI-Assisted Development & Architecture Docs

> **Using an AI Coding Assistant (Gemini, Cursor, Copilot, Claude)?**  
> Read **[`GEMINI.md`](./GEMINI.md)** before writing or generating any code. It contains our strict vibe-coding guardrails, official documentation links, modular folder rules, and core TypeScript contracts.

---

## Getting Started

### Current implementation milestone

The extension sensor currently provides:

- typed product and ingestion contracts in `packages/contracts/`;
- Amazon product-page extraction with exchange-price protection and payload validation;
- client-side 64-bit dHash generation for loaded product images;
- cached selector configuration through WXT storage;
- idle-time Amazon.in search and PDP-carousel harvesting with inline verdict badges;
- batches of up to 60 card items sent to `POST /api/v1/ingest/batch`, which returns ingestion counts and compact verdicts.

The backend ingestion API and web hub live in `apps/web/`, while the browser sensor remains isolated in `apps/extension/`. Versioned selector and exclusion JSON is served from `/api/v1/config/selectors` and `/api/v1/config/exclusions`; the extension validates and caches these configs for 24 hours.

Batch ingestion carries passive page metrics in the existing request. The server owns anomaly classification, distinct-install aggregation, snapshot requests, GitHub issue management, and optional Telegram alerts. DOM snapshots are captured only after the server requests one and are limited to the scoped, PII-scrubbed regions from `apps/extension/src/utils/domPruner.ts`.

The self-healing schema change is migration `apps/web/drizzle/0006_familiar_mister_fear.sql`. Review it and apply it to the configured PostgreSQL database with `pnpm --filter @daam/web db:migrate`; migration application is not part of `pnpm build`.

### Database foundation

The Neon/Drizzle schema is isolated under `apps/web/src/db/` so server-only database code is not imported into the browser extension package.

1. Copy the root `.env.example` to `.env` and set `DATABASE_URL` to a Neon PostgreSQL connection string. Set `WXT_API_URL` for the extension API. Never commit `.env`.
2. Generate a migration after schema changes:

    ```bash
    pnpm db:generate
    ```

3. Apply tracked migrations to the configured database:

    ```bash
    pnpm db:migrate
    ```

For quick development-only schema iteration, Drizzle Kit also exposes:

```bash
pnpm db:push
```

Populate the development database with idempotent 90-day histories for three Amazon India demo ASINs:

```bash
pnpm db:seed
```

Configure the web database and extension API URL before running the two apps:

```bash
# Repository root .env
DATABASE_URL=postgresql://...
WXT_API_URL="http://localhost:3002"
```

Start the web API, then start the extension:

```bash
pnpm --filter @daam/web dev
pnpm dev
```

The schema uses integer identity keys and lookup foreign keys so `price_history` does not repeat platform or seller strings.

### 1. Prerequisites (`Node.js` & `pnpm`)

Make sure you have **Node.js (v20+)** installed. This project strictly uses **`pnpm`**.

**Don't have `pnpm` installed?** Enable it in 5 seconds using Node's built-in Corepack (no global npm install needed):

```bash
corepack enable
corepack prepare pnpm@latest --activate
```

_(Alternatively, install via standalone script or npm: `npm install -g pnpm`)_

Verify your installation:

```bash
node -v
pnpm -v
```

### 2. Clone & Install

```bash
git clone [https://github.com/ZNAXNOR/Daam.git](https://github.com/ZNAXNOR/Daam.git)
cd Daam
pnpm install
```

### 3. Run the Extension in Development Mode

```bash
# Start the extension WXT dev server (opens a dedicated Chrome instance with Hot Reload)
pnpm dev

# Or run in Firefox
pnpm dev:firefox
```

### Amazon.in Selector Audit

Run the development-only Playwright audit in a visible Chromium window:

```bash
pnpm tsx scripts/audit-selectors.ts
```

By default, the audit checks the homepage, search, deals, bestsellers, and a sample product page. Set `AMAZON_AUDIT_URLS` to a comma- or newline-separated URL list to customize the pages checked.

### Development Extraction Snapshots

The development snapshot tool records local debugging data when the Amazon.in extractor appears to fail. It is intended for contributors fixing selectors or extractors. It is not an internet-facing service and is disabled from normal production behavior.

#### Start and verify

The collector is mounted automatically by the extension's WXT/Vite server. No separate `pnpm dev:snapshots` process is needed. Start the development extension normally:

```bash
pnpm --filter @daam/extension dev
```

Confirm the middleware at `http://127.0.0.1:3000/__daam_dev/health`; it returns `{"ok":true}`. Snapshot and resolve requests are forwarded by the extension background worker with a per-dev-session token. Requests without that token are rejected.

#### Capture a snapshot

A snapshot is created automatically when the extension detects one of these conditions:

- `RUNTIME_EXCEPTION`: extraction code threw an error.
- `ZERO_EXTRACTION`: Amazon ASINs were found, but no matching data was extracted.
- `LOW_COVERAGE`: at least one discovered ASIN was not extracted.
- `PARTIAL_DATA_DROP`: a matched card is missing a title or price.

You can also capture the current page manually while it is open in the browser:

```text
Alt+Shift+S
```

Manual captures use the `MANUAL_CAPTURE` failure reason and are ignored on excluded URLs. Captures are deduplicated by issue and failure reason for the page load.

#### Inspect snapshot files

Snapshots are stored locally in:

```text
.debug-snapshots/<issue-id>/
```

Each capture contains:

| File | Purpose |
| --- | --- |
| `meta.json` | Sanitized source URL, issue ID, page type, failure reason, timestamp, and viewport size. |
| `diagnostics.json` | Selector hit counts, extraction coverage, matched-card counts, sample items, errors, and a `truncated` flag. |
| `dom-pruned.html` | Sanitized HTML from explicit product-grid or product-detail scopes only; navigation, account, and delivery regions are not captured. |
| `missed-cards.html` | Up to five missed product-card fragments, within the shared 150 KB HTML budget. |
| `prompt.md` | A short instruction for follow-up debugging with the files above. |

Text is scrubbed for email addresses, Indian phone numbers, greetings, delivery fragments, and address-adjacent pincodes. Only an allowlist of structural attributes is retained; URLs have query strings and hashes removed, and Amazon product links are reduced to `/dp/<ASIN>`. `.debug-snapshots/` is excluded from Git and must not be committed.

#### Snapshot lifecycle

The development content script sends snapshot and resolve messages through the extension background worker to the local Vite middleware. When extraction recovers, the middleware deletes that issue's snapshot directory.

The middleware routes are:

| Method    | Route       | Purpose                                    |
| --------- | ----------- | ------------------------------------------ |
| `GET`     | `/__daam_dev/health`   | Verify the dev middleware is running. |
| `POST`    | `/__daam_dev/snapshot` | Store a scoped snapshot payload. |
| `POST`    | `/__daam_dev/resolve`  | Delete a resolved issue snapshot. |

#### Troubleshooting

**The dev server exits with `EADDRINUSE`**

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen |
  Select-Object LocalAddress, LocalPort, OwningProcess
```

Free port `3000` and restart the extension dev command; the middleware uses the same fixed loopback port as WXT. If snapshots do not appear, ensure the extension is running in development mode and the page is an eligible Amazon.in route.

### 4. Build for Production

```bash
# Typecheck the codebase
pnpm compile

# Build the extension and web packages
pnpm build

# Package into store-ready .zip files
pnpm zip
```

---

## Tech Stack

- **Extension Sensor:** [WXT Framework](https://wxt.dev) (Manifest V3, TypeScript, Shadow DOM UI)
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com/docs) mapped to [Material Design 3 Tokens](https://m3.material.io)
- **API & Web Hub:** [Hono](https://hono.dev) + Next.js deployed via Dokploy
- **Database:** PostgreSQL + [Drizzle ORM](https://orm.drizzle.team) (Write-on-change time-series deduplication)
- **Edge & Open Data Storage:** Cloudflare CDN & Cloudflare R2

---

## License

Released under the [MIT License](https://www.google.com/search?q=./LICENSE).
