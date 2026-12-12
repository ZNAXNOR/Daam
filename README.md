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

The backend ingestion API and web hub live in `apps/web/`, while the browser sensor remains isolated in `apps/extension/`.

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

#### Start the collector

In the repository root, open a second terminal and run:

```bash
pnpm dev:snapshots
```

The collector listens only on `127.0.0.1:4567`. Confirm it is running by opening:

```text
http://127.0.0.1:4567/health
```

The browser or terminal should receive `OK`. Do not open an Amazon path such as `/amazon.in` directly on this server: it is an API, not a web page.

Next, start the development extension with `pnpm dev`, load it in Chromium or Firefox, and visit an Amazon.in page. Keep both terminals running while debugging.

#### Capture a snapshot

A snapshot is created automatically when the extension detects one of these conditions:

- `RUNTIME_EXCEPTION`: extraction code threw an error.
- `ZERO_EXTRACTION`: Amazon ASIN cards were found, but no matching data was extracted.
- `LOW_COVERAGE`: fewer than 60% of discovered ASIN cards were extracted.
- `PARTIAL_DATA_DROP`: more than 50% of matched cards are missing a title or price.

You can also capture the current page manually while it is open in the browser:

```text
Alt+Shift+S
```

Manual captures use the `MANUAL_CAPTURE` failure reason and are ignored on excluded URLs. Snapshots are deduplicated for the current issue and failure reason, so pressing the shortcut repeatedly does not overwrite or multiply the same capture.

#### Inspect snapshot files

Snapshots are stored locally in:

```text
.debug-snapshots/<issue-id>/
```

Each capture contains:

| File | Purpose |
| --- | --- |
| `meta.json` | Source URL, issue ID, page type, failure reason, timestamp, and viewport size. |
| `diagnostics.json` | Selector hit counts, extraction coverage, matched-card counts, sample items, and errors. |
| `dom-pruned.html` | A cleaned copy of the page DOM with scripts, styles, SVGs, iframes, and other noise removed. |
| `missed-cards.html` | The DOM of product containers that were not successfully extracted. |
| `prompt.md` | A short instruction for follow-up debugging with the files above. |

Issue IDs are derived from the Amazon hostname, route, and page type. This makes snapshots easy to group by page kind, such as a product page or search listing. `.debug-snapshots/` is excluded from Git by `.gitignore` and should not contain production user data or be committed.

#### Snapshot lifecycle

The extension sends data to the collector with `POST /snapshot`. When the same issue later reaches a healthy extraction state, the extension sends `POST /resolve`, and the collector deletes that issue's snapshot directory.

The collector supports:

| Method    | Route       | Purpose                                    |
| --------- | ----------- | ------------------------------------------ |
| `GET`     | `/health`   | Verify the collector is running.           |
| `POST`    | `/snapshot` | Store a snapshot payload.                  |
| `POST`    | `/resolve`  | Delete a resolved issue snapshot.          |
| `OPTIONS` | Any route   | CORS preflight response for the extension. |

Example API checks from PowerShell:

```powershell
Invoke-WebRequest http://127.0.0.1:4567/health

Invoke-RestMethod -Method Post -Uri http://127.0.0.1:4567/resolve `
  -ContentType 'application/json' `
  -Body '{"issueId":"example__route__listing","sessionId":"example-session"}'
```

Do not use `/resolve` with a real issue ID unless you intentionally want to delete that snapshot.

#### Troubleshooting

**The collector exits with `EADDRINUSE`**

Port `4567` is already occupied. Confirm which process owns it:

```powershell
Get-NetTCPConnection -LocalPort 4567 -State Listen |
  Select-Object LocalAddress, LocalPort, OwningProcess
```

Use `Invoke-WebRequest http://127.0.0.1:4567/health` to verify whether the existing listener is already the snapshot collector. If it is, stop the extra `pnpm dev:snapshots` process. If it is not, stop or reconfigure the conflicting application, then start the collector again.

**The browser shows `Method not allowed`**

The snapshot server only supports `GET /health`. It rejects normal `GET` requests to `/snapshot`, `/resolve`, and arbitrary paths. Use `/health` for a browser check; the extension sends `POST` requests to the data routes automatically.

**The snapshot directory does not appear**

Make sure the collector is running, the extension is a development build, and the page is on an allowed Amazon.in route. Check the extension console for `[Daam snapshot] Local collector is unavailable.` and confirm that `http://127.0.0.1:4567/health` returns `OK`.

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
