# Marketplace Onboarding Checklist

Follow this 5-step checklist to add a new marketplace to Daam without touching `BatchHarvester` or other store adapters.

## 1. Add Site Rules to Configs
- Add the new platform key (matching `StorePlatformSchema` in `packages/contracts/src/platform.ts`) to `apps/extension/src/config/selectors.json`.
- Add domain-specific checkout, cart, auth, and account exclusion paths to `apps/extension/src/config/exclusions.json`.
- Bump `"version"` in both `selectors.json` and `exclusions.json` so remote config caching and self-heal telemetry stay aligned.

## 2. Implement `PlatformAdapter`
- Create `apps/extension/src/adapters/<site>.ts` implementing `PlatformAdapter` from `src/harvesting/platformAdapter.ts`.
- Keep all DOM, JSON-LD, or `ExecutionWorld.MAIN` state extraction isolated inside `src/extractors/<site>.ts` and `src/adapters/<site>.ts`.
- For hyperlocal quick-commerce platforms (e.g. Blinkit), implement `getLocationKey(doc)` returning a coarse city/pincode bucket (e.g. `"in-400703"` or `"mumbai"`), never a street address.

## 3. Wire a Thin WXT Entrypoint
- Create or update `apps/extension/entrypoints/<site>.content.ts` matching the site domain.
- Instantiate `<Site>Adapter`, pass it to `BatchHarvester` for listing/carousel harvesting, and mount `Chip` on PDP pages.
- Do not add the domain to production `host_permissions` in `wxt.config.ts` until step 5 passes.

## 4. Add Offline Fixtures & Audit URLs
- Add 2–3 sanitized HTML fixtures under `apps/extension/tests/fixtures/<site>/` covering PDP, search/listing cards, and deals/carousels.
- Add unit tests in `apps/extension/tests/<site>.test.ts` verifying `classifyPage`, `extractPdp`, `extractSearchCard`, and `domPruner` PII stripping.
- Add representative audit URLs to `scripts/audit-selectors.ts`.

## 5. Enable After >=80% Coverage
- Run `pnpm compile`, `pnpm test`, and `pnpm build` in CI.
- Enable the site in production only after hitting >=80% extraction coverage across PDP and listing fixtures with zero PII leaks.
