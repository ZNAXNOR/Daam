/**
 * Daam Frontend Data & API Service Layer
 *
 * All mock catalogue arrays (`categories`, `retailersConfig`, `productsData`) live here
 * behind strict TypeScript interfaces so backend endpoints can be swapped in cleanly.
 *
 * TODO(backend): Set `NEXT_PUBLIC_API_BASE_URL` (e.g. pointing to the Hono / Next.js API
 * on `origin/Dev/website` under `/api/v1/*`) and replace mock returns below with live `fetch()` calls.
 */

import type { UserClassification } from './config';

export type ShoppingCategory =
  | 'All Shopping'
  | 'Quick Commerce'
  | 'E-commerce'
  | 'Pharma'
  | 'Lab Tests';

export type RetailerGroup = Exclude<ShoppingCategory, 'All Shopping'>;

export type ProductSvgId =
  | 'phone-graphite'
  | 'phone-blue'
  | 'phone-mint'
  | 'phone-white'
  | 'buds-fe'
  | 'phone-iphone16'
  | 'phone-oneplus12'
  | 'phone-xiaomi14'
  | 'grain-bag'
  | 'rice-bag'
  | 'sanitizer-bottle'
  | 'thermometer-icon'
  | 'lab-test-icon';

export interface RetailerConfig {
  key: string;
  group: RetailerGroup;
  deliveryCharge: number;
  searchUrl: string;
  /** Typical default ETA when a product offer does not override it. */
  defaultEta: string;
  /** Typical freshness label when a product offer does not override it. */
  defaultLastUpdated: string;
  /** Optional backend platform identifier (e.g. 'amazon_in', 'flipkart') for API mapping. */
  platformId?: string;
  /** Canonical store ID shared with the Chrome extension (`daam_enabled_stores`). */
  extensionStoreId?: string;
  /** Marketplace name stored in SQLite `products.marketplace` when different from `key`. */
  sqliteMarketplace?: string;
}

export interface ProductOfferMeta {
  deliveryEta: string;
  inStock: boolean;
  lastUpdated: string;
  productUrl?: string | null;
  mrp?: number | null;
  asinOrSku?: string;
  marketplace?: string;
  updatedAt?: string;
}

export interface Product {
  id: string;
  name: string;
  brand: string;
  variant: string;
  subtitle: string;
  category: string;
  channels: string[];
  specifications: string[];
  tags: string[];
  /** Optional real product image URL from backend/CDN. Falls back to `svgId` when omitted or broken. */
  imageUrl?: string | null;
  /** Inline vector artwork symbol ID used as fallback when `imageUrl` is unavailable. */
  svgId: ProductSvgId;
  /** Map of retailer display key -> observed selling price in INR. */
  storePriceMap: Record<string, number>;
  /** Optional per-retailer real-world availability, ETA, and freshness overrides. */
  offerMetaMap?: Record<string, Partial<ProductOfferMeta>>;
  /** Optional canonical platform product ID (ASIN/FSN/SKU) once wired to live API. */
  canonicalId?: string;
  /** All ASIN/SKU strings grouped under this canonical product row. */
  rawGroupAsins?: string[];
}

export interface ApiProductRow {
  id: number;
  asin_or_sku: string;
  title: string;
  brand: string | null;
  category: string;
  image_url: string | null;
  marketplace: string;
  current_price: number;
  mrp: number | null;
  delivery_eta: string | null;
  in_stock: boolean;
  product_url: string | null;
  updated_at: string;
}

export interface ApiPriceSnapshotPoint {
  id: number;
  price: number;
  captured_at: string;
}

export interface ApiProductDetailResponse {
  product: ApiProductRow;
  canonicalKey: string;
  comparisons: ApiProductRow[];
  priceHistory: {
    byMarketplace: Record<string, ApiPriceSnapshotPoint[]>;
    timeframes: Record<TimeframePeriod, Record<string, ApiPriceSnapshotPoint[]>>;
  };
  stats: {
    lowestPrice: number;
    highestPrice: number;
    averagePrice: number;
    lowestMarketplace: string;
    storeCount: number;
    snapshotCount: number;
  };
}

export interface ApiSettingsResponse {
  id: number;
  theme: 'light' | 'dark';
  enabled_stores_json: string;
  enabled_stores: string[];
  active_pincode: string;
}

export interface UpdateSettingsPayload {
  theme?: 'light' | 'dark';
  enabled_stores?: string[];
  active_pincode?: string;
}

export interface StoreOffer extends RetailerConfig, ProductOfferMeta {
  price: number;
  formattedPrice: string;
}

export type TimeframePeriod = '1M' | '3M' | '6M' | '1Y';

export interface PriceHistoryPoint {
  index: number;
  price: number;
  timestamp?: string;
  label?: string;
}

export type SnapshotPeriod = 'weekly' | 'monthly' | 'annual';

export interface PriceSnapshotRow {
  product_id: string;
  canonical_title: string;
  brand: string;
  category: string;
  retailer: string;
  price_inr: number;
  delivery_inr: number;
  in_stock: boolean;
  region_pincode: string;
  captured_at_utc: string;
}

export interface FeedbackSubmission {
  reason: string;
  note: string;
  submittedAt: string;
}

export interface FeedbackResponse {
  success: boolean;
  storage: 'api' | 'device' | 'session';
}

export interface SearchProductsParams {
  query?: string;
  category?: ShoppingCategory;
}

export interface UserProfileSyncPayload {
  name: string;
  handle: string;
  bio: string;
  classification: UserClassification;
  joinedSince: string;
  accentIndex: number;
  googleEmail?: string | null;
  emailUpdatesOptIn?: boolean;
}

export interface UsernameCheckResult {
  available: boolean;
  reason?: string;
}

export interface GoogleAuthUser {
  email: string;
  name: string;
  avatarUrl?: string;
}

export interface PublicProfile {
  name: string;
  handle: string;
  bio: string;
  joinedSince: string;
  classification?: UserClassification;
  avatarDataUrl?: string;
  presetInitials: string;
  presetBg: string;
  accentIndex: number;
}

export interface PublicProfileQueryFallback {
  n?: string | null;
  b?: string | null;
  j?: string | null;
  t?: string | null;
}

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? '';

export const categories: readonly ShoppingCategory[] = [
  'All Shopping',
  'Quick Commerce',
  'E-commerce',
  'Pharma',
  'Lab Tests',
];

export const CANONICAL_EXTENSION_STORE_IDS = [
  'amazon',
  'flipkart',
  'zepto',
  'instamart',
  'blinkit',
  'bigbasket',
  'flipkart-minutes',
  'amazon-now',
  'tata-1mg-pharma',
  'pharmeasy-pharma',
  'truemeds-pharma',
  'netmeds',
  'tata-1mg-labs',
  'pharmeasy-labs',
  'orangelabs',
] as const;

export const retailersConfig: readonly RetailerConfig[] = [
  { key: 'Amazon', group: 'E-commerce', deliveryCharge: 49, searchUrl: 'https://www.amazon.in/s?k=', defaultEta: 'Tomorrow', defaultLastUpdated: 'Updated 6m ago', platformId: 'amazon_in', extensionStoreId: 'amazon', sqliteMarketplace: 'Amazon' },
  { key: 'Flipkart', group: 'E-commerce', deliveryCharge: 40, searchUrl: 'https://www.flipkart.com/search?q=', defaultEta: '2 days', defaultLastUpdated: 'Updated 9m ago', platformId: 'flipkart', extensionStoreId: 'flipkart', sqliteMarketplace: 'Flipkart' },
  { key: 'Croma', group: 'E-commerce', deliveryCharge: 0, searchUrl: 'https://www.croma.com/searchB?q=', defaultEta: '2 days', defaultLastUpdated: 'Updated 14m ago', sqliteMarketplace: 'Croma' },
  { key: 'Reliance Digital', group: 'E-commerce', deliveryCharge: 49, searchUrl: 'https://www.reliancedigital.in/search?q=', defaultEta: '3 days', defaultLastUpdated: 'Updated 18m ago', sqliteMarketplace: 'Reliance Digital' },
  { key: 'Zepto', group: 'Quick Commerce', deliveryCharge: 25, searchUrl: 'https://www.zeptonow.com/search?query=', defaultEta: '10 mins', defaultLastUpdated: 'Updated 3m ago', extensionStoreId: 'zepto', sqliteMarketplace: 'Zepto' },
  { key: 'Swiggy Instamart', group: 'Quick Commerce', deliveryCharge: 25, searchUrl: 'https://www.swiggy.com/instamart/search?custom_back=true&query=', defaultEta: '15 mins', defaultLastUpdated: 'Updated 4m ago', extensionStoreId: 'instamart', sqliteMarketplace: 'Swiggy Instamart' },
  { key: 'Blinkit', group: 'Quick Commerce', deliveryCharge: 25, searchUrl: 'https://blinkit.com/s/?q=', defaultEta: '12 mins', defaultLastUpdated: 'Updated 2m ago', extensionStoreId: 'blinkit', sqliteMarketplace: 'Blinkit' },
  { key: 'BigBasket', group: 'Quick Commerce', deliveryCharge: 30, searchUrl: 'https://www.bigbasket.com/ps/?q=', defaultEta: 'Tomorrow', defaultLastUpdated: 'Updated 11m ago', extensionStoreId: 'bigbasket', sqliteMarketplace: 'BigBasket' },
  { key: 'Flipkart Minutes', group: 'Quick Commerce', deliveryCharge: 20, searchUrl: 'https://www.flipkart.com/search?marketplace=HYPERLOCAL&q=', defaultEta: '15 mins', defaultLastUpdated: 'Updated 5m ago', extensionStoreId: 'flipkart-minutes', sqliteMarketplace: 'Flipkart Minutes' },
  { key: 'Amazon Now', group: 'Quick Commerce', deliveryCharge: 25, searchUrl: 'https://www.amazon.in/s?k=', defaultEta: '20 mins', defaultLastUpdated: 'Updated 6m ago', extensionStoreId: 'amazon-now', sqliteMarketplace: 'Amazon Now' },
  { key: 'Tata 1mg', group: 'Pharma', deliveryCharge: 25, searchUrl: 'https://www.1mg.com/search/all?name=', defaultEta: 'Same day', defaultLastUpdated: 'Updated 7m ago', extensionStoreId: 'tata-1mg-pharma', sqliteMarketplace: 'Tata 1mg' },
  { key: 'PharmEasy', group: 'Pharma', deliveryCharge: 30, searchUrl: 'https://pharmeasy.in/search/all?name=', defaultEta: 'Tomorrow', defaultLastUpdated: 'Updated 12m ago', extensionStoreId: 'pharmeasy-pharma', sqliteMarketplace: 'PharmEasy' },
  { key: 'Truemeds', group: 'Pharma', deliveryCharge: 25, searchUrl: 'https://www.truemeds.in/search/', defaultEta: '2 days', defaultLastUpdated: 'Updated 10m ago', extensionStoreId: 'truemeds-pharma', sqliteMarketplace: 'Truemeds' },
  { key: 'Netmeds', group: 'Pharma', deliveryCharge: 25, searchUrl: 'https://www.netmeds.com/products?q=', defaultEta: '2 days', defaultLastUpdated: 'Updated 16m ago', extensionStoreId: 'netmeds', sqliteMarketplace: 'Netmeds' },
  { key: 'Apollo Pharmacy', group: 'Pharma', deliveryCharge: 25, searchUrl: 'https://www.apollopharmacy.in/search-medicines/', defaultEta: '2 hrs', defaultLastUpdated: 'Updated 5m ago', sqliteMarketplace: 'Apollo Pharmacy' },
  { key: 'Tata 1mg Labs', group: 'Lab Tests', deliveryCharge: 0, searchUrl: 'https://www.1mg.com/labs/search?name=', defaultEta: 'Tomorrow, 7 AM', defaultLastUpdated: 'Updated 20m ago', extensionStoreId: 'tata-1mg-labs', sqliteMarketplace: 'Tata 1mg' },
  { key: 'PharmEasy Diagnostics', group: 'Lab Tests', deliveryCharge: 0, searchUrl: 'https://pharmeasy.in/diagnostics/search/all?q=', defaultEta: 'Tomorrow, 8 AM', defaultLastUpdated: 'Updated 22m ago', extensionStoreId: 'pharmeasy-labs', sqliteMarketplace: 'PharmEasy' },
  { key: 'OrangeLabs', group: 'Lab Tests', deliveryCharge: 0, searchUrl: 'https://www.orangehealth.in/lab-tests-mumbai?search=', defaultEta: 'Tomorrow, 7 AM', defaultLastUpdated: 'Updated 15m ago', extensionStoreId: 'orangelabs', sqliteMarketplace: 'OrangeLabs' },
  { key: 'Apollo 24|7', group: 'Lab Tests', deliveryCharge: 0, searchUrl: 'https://www.apollo247.com/lab-tests/search?query=', defaultEta: 'Next morning', defaultLastUpdated: 'Updated 15m ago', sqliteMarketplace: 'Apollo 24|7' },
  { key: 'Metropolis', group: 'Lab Tests', deliveryCharge: 0, searchUrl: 'https://www.metropolisindia.com/search?query=', defaultEta: 'Tomorrow, 7 AM', defaultLastUpdated: 'Updated 25m ago', sqliteMarketplace: 'Metropolis' },
];

const LEGACY_SEED_DEFAULT_STORES = new Set<string>([
  'Amazon',
  'Flipkart',
  'Croma',
  'Reliance Digital',
  'Blinkit',
  'Zepto',
  'Swiggy Instamart',
  'BigBasket',
  'Tata 1mg',
  'PharmEasy',
  'Truemeds',
  'Netmeds',
  'Apollo Pharmacy',
  'OrangeLabs',
]);

const EXTENSION_ID_TO_RETAILER_KEY = new Map<string, string>(
  retailersConfig
    .filter((r): r is RetailerConfig & { extensionStoreId: string } => Boolean(r.extensionStoreId))
    .map((r) => [r.extensionStoreId, r.key]),
);

const STORE_TOKEN_TO_RETAILER_KEY = new Map<string, string>();
for (const store of retailersConfig) {
  STORE_TOKEN_TO_RETAILER_KEY.set(store.key.toLowerCase(), store.key);
  if (store.extensionStoreId) {
    STORE_TOKEN_TO_RETAILER_KEY.set(store.extensionStoreId.toLowerCase(), store.key);
  }
}

export function getExtensionStoreIdsFromSources(sources: Record<string, boolean>): string[] {
  return retailersConfig
    .filter((store): store is RetailerConfig & { extensionStoreId: string } =>
      Boolean(store.extensionStoreId && sources[store.key]),
    )
    .map((store) => store.extensionStoreId);
}

/**
 * Applies canonical extension store IDs to the WebApp's Connected Stores map.
 * Non-extension retailers (Croma, Reliance Digital, Apollo, Metropolis) keep their existing toggle state.
 */
export function applyExtensionStoreIdsToSources(
  current: Record<string, boolean>,
  enabledStoreIds: readonly string[],
): Record<string, boolean> {
  const enabledSet = new Set(enabledStoreIds.map((id) => id.trim().toLowerCase()));
  const next: Record<string, boolean> = { ...current };
  for (const store of retailersConfig) {
    if (!store.extensionStoreId) continue;
    next[store.key] = enabledSet.has(store.extensionStoreId.toLowerCase());
  }
  return next;
}

export function getSettingsStoreNamesFromSources(sources: Record<string, boolean>): string[] {
  return retailersConfig.filter((store) => Boolean(sources[store.key])).map((store) => store.key);
}

/**
 * Maps `GET /api/settings` `enabled_stores` (either display names or canonical extension IDs)
 * into the WebApp's Connected Stores boolean record.
 */
export function applySettingsStoresToSources(enabledStores: readonly string[]): Record<string, boolean> {
  const next: Record<string, boolean> = {};
  for (const store of retailersConfig) {
    next[store.key] = false;
  }

  for (const raw of enabledStores) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    const mapped =
      EXTENSION_ID_TO_RETAILER_KEY.get(trimmed.toLowerCase()) ??
      STORE_TOKEN_TO_RETAILER_KEY.get(trimmed.toLowerCase());
    if (mapped) {
      next[mapped] = true;
    }
  }

  // The initial SQLite seed omits split Lab/Quick-Commerce keys; expand only when matching the exact seed list.
  const isExactLegacySeed =
    enabledStores.length === LEGACY_SEED_DEFAULT_STORES.size &&
    enabledStores.every((s) => LEGACY_SEED_DEFAULT_STORES.has(s));
  if (isExactLegacySeed) {
    next['Tata 1mg Labs'] = true;
    next['PharmEasy Diagnostics'] = true;
    next['Flipkart Minutes'] = true;
    next['Amazon Now'] = true;
    next['Apollo 24|7'] = true;
    next['Metropolis'] = true;
  }

  return next;
}

export function resolveRetailerKeyForApiRow(marketplace: string, category: string): string {
  const marketLower = marketplace.trim().toLowerCase();
  const catLower = category.trim().toLowerCase();
  const isLab = catLower.includes('lab') || catLower.includes('diagnostic');

  if (isLab) {
    if (marketLower === 'tata 1mg' || marketLower === 'tata 1mg labs') return 'Tata 1mg Labs';
    if (marketLower === 'pharmeasy' || marketLower === 'pharmeasy diagnostics') {
      return 'PharmEasy Diagnostics';
    }
    if (marketLower === 'orangelabs' || marketLower === 'orange labs' || marketLower === 'orangehealth') {
      return 'OrangeLabs';
    }
  }

  if (marketLower === 'instamart' || marketLower === 'swiggy instamart') return 'Swiggy Instamart';
  if (marketLower === 'amazon_in' || marketLower === 'amazon') return 'Amazon';
  if (marketLower === 'reliance_digital' || marketLower === 'reliance digital') return 'Reliance Digital';
  if (marketLower === 'flipkart minutes' || marketLower === 'flipkart-minutes') return 'Flipkart Minutes';
  if (marketLower === 'amazon now' || marketLower === 'amazon-now') return 'Amazon Now';
  if (marketLower === 'orangelabs' || marketLower === 'orange labs' || marketLower === 'orangehealth') {
    return 'OrangeLabs';
  }
  if (marketLower === 'tata 1mg' || marketLower === 'tata-1mg-pharma') return 'Tata 1mg';
  if (marketLower === 'pharmeasy' || marketLower === 'pharmeasy-pharma') return 'PharmEasy';
  if (marketLower === 'truemeds' || marketLower === 'truemeds-pharma') return 'Truemeds';

  const exactMatch = retailersConfig.find((r) => r.key.toLowerCase() === marketLower);
  return exactMatch ? exactMatch.key : marketplace.trim();
}

export function resolveApiMarketplaceForRetailer(storeKey: string): string {
  const store = retailersConfig.find((r) => r.key === storeKey);
  return store?.sqliteMarketplace ?? storeKey;
}

export function formatRelativeTime(isoString: string | null | undefined): string {
  if (!isoString) return 'Updated recently';
  const parsed = Date.parse(isoString);
  if (!Number.isFinite(parsed)) return 'Updated recently';
  const diffMs = Math.max(0, Date.now() - parsed);
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) return 'Updated just now';
  if (diffMins < 60) return `Updated ${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Updated ${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Updated yesterday';
  if (diffDays < 30) return `Updated ${diffDays}d ago`;
  return new Date(parsed).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function formatShortDate(isoString: string): string {
  const parsed = Date.parse(isoString);
  if (!Number.isFinite(parsed)) return '';
  return new Date(parsed).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

function computeCanonicalTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/(\d+)\s*(gb|tb|kg|gm|g|ml|l|mg)\b/g, '$1$2')
    .replace(/\b(tablets?|tabs?|capsules?|caps?|pack of)\b/g, (m) =>
      m === 'tabs' || m === 'tab' ? 'tablet' : m === 'capsules' ? 'capsule' : m,
    )
    .replace(/\b(complete blood count)\b/g, 'cbc')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function titlesMatchGroup(a: string, b: string): boolean {
  const keyA = computeCanonicalTitleKey(a);
  const keyB = computeCanonicalTitleKey(b);
  if (!keyA || !keyB) return false;
  if (keyA === keyB) return true;
  const tokensA = new Set(keyA.split(' ').filter((t) => t.length >= 2));
  const tokensB = new Set(keyB.split(' ').filter((t) => t.length >= 2));
  if (tokensA.size === 0 || tokensB.size === 0) return false;
  const smaller = tokensA.size <= tokensB.size ? tokensA : tokensB;
  const larger = tokensA.size <= tokensB.size ? tokensB : tokensA;
  if (smaller.size < 2) return false;
  let hits = 0;
  for (const token of smaller) {
    if (larger.has(token)) hits += 1;
  }
  return hits === smaller.size;
}

function pickFallbackSvg(title: string, category: string): ProductSvgId {
  const low = `${title} ${category}`.toLowerCase();
  if (low.includes('iphone')) return 'phone-iphone16';
  if (low.includes('s24') || low.includes('galaxy')) {
    if (low.includes('blue')) return 'phone-blue';
    if (low.includes('mint')) return 'phone-mint';
    if (low.includes('white')) return 'phone-white';
    return 'phone-graphite';
  }
  if (low.includes('oneplus')) return 'phone-oneplus12';
  if (low.includes('xiaomi')) return 'phone-xiaomi14';
  if (low.includes('bud') || low.includes('ear') || low.includes('headphone') || low.includes('audio')) {
    return 'buds-fe';
  }
  if (low.includes('rice')) return 'rice-bag';
  if (low.includes('atta') || low.includes('wheat') || low.includes('flour') || low.includes('grocer')) {
    return 'grain-bag';
  }
  if (low.includes('thermometer')) return 'thermometer-icon';
  if (low.includes('cbc') || low.includes('blood') || low.includes('lab') || low.includes('test')) {
    return 'lab-test-icon';
  }
  if (low.includes('dolo') || low.includes('tablet') || low.includes('pharma') || low.includes('sanitizer')) {
    return 'sanitizer-bottle';
  }
  return 'phone-graphite';
}

function extractSpecsFromTitle(title: string, category: string): string[] {
  const specs = new Set<string>();
  const matches = title.match(/\b\d+\s?(?:GB|TB|kg|gm|g|ml|mg|L|Tablets?|Caps?)\b/gi) ?? [];
  for (const m of matches) specs.add(m.replace(/\s+/g, ' ').trim());
  for (const color of ['Black', 'Graphite', 'Blue', 'Mint', 'White', 'Ultramarine', 'Emerald', 'Silver', 'Gold']) {
    if (new RegExp(`\\b${color}\\b`, 'i').test(title)) specs.add(color);
  }
  if (category.trim()) specs.add(category.trim());
  return [...specs];
}

function deriveVariantLabel(title: string, category: string, specs: string[]): string {
  const nonCat = specs.filter((s) => s.toLowerCase() !== category.toLowerCase());
  if (nonCat.length > 0) return nonCat.slice(0, 2).join(' | ');
  const paren = title.match(/\(([^)]+)\)/);
  if (paren?.[1]) return paren[1].trim();
  return category || 'Online offer';
}

/**
 * Groups flat SQLite `products` rows (1 row per marketplace/SKU) into canonical
 * comparison cards so multi-store offers collapse into a single `Product`.
 */
export function groupApiRowsToProducts(rows: readonly ApiProductRow[]): Product[] {
  const groups: ApiProductRow[][] = [];

  for (const row of rows) {
    const existing = groups.find((group) =>
      group.some(
        (member) =>
          member.asin_or_sku.toLowerCase() === row.asin_or_sku.toLowerCase() ||
          titlesMatchGroup(member.title, row.title),
      ),
    );
    if (existing) {
      existing.push(row);
    } else {
      groups.push([row]);
    }
  }

  return groups.map((group) => {
    // Prefer Amazon ASIN as the canonical product ID so extension links match WebApp URLs 1:1.
    const sorted = [...group].sort((a, b) => {
      const aAmazon = a.marketplace.toLowerCase() === 'amazon' ? 0 : 1;
      const bAmazon = b.marketplace.toLowerCase() === 'amazon' ? 0 : 1;
      if (aAmazon !== bAmazon) return aAmazon - bAmazon;
      if (a.in_stock !== b.in_stock) return a.in_stock ? -1 : 1;
      return a.current_price - b.current_price;
    });

    const primary = sorted[0];
    const imageRow = sorted.find((r) => Boolean(r.image_url));
    const brand =
      sorted.find((r) => r.brand && r.brand.trim())?.brand?.trim() ||
      primary.title.split(/\s+/)[0] ||
      'Daam';
    const specs = extractSpecsFromTitle(primary.title, primary.category);
    const variant = deriveVariantLabel(primary.title, primary.category, specs);

    const storePriceMap: Record<string, number> = {};
    const offerMetaMap: Record<string, Partial<ProductOfferMeta>> = {};

    for (const row of sorted) {
      const retailerKey = resolveRetailerKeyForApiRow(row.marketplace, row.category);
      const prevPrice = storePriceMap[retailerKey];
      // Keep the lowest in-stock price if two rows map to the same retailer key.
      if (prevPrice !== undefined) {
        const prevInStock = offerMetaMap[retailerKey]?.inStock ?? true;
        if (prevInStock && !row.in_stock) continue;
        if (prevInStock === row.in_stock && row.current_price >= prevPrice) continue;
      }
      storePriceMap[retailerKey] = row.current_price;
      offerMetaMap[retailerKey] = {
        deliveryEta: row.delivery_eta ?? undefined,
        inStock: row.in_stock,
        lastUpdated: formatRelativeTime(row.updated_at),
        productUrl: row.product_url,
        mrp: row.mrp,
        asinOrSku: row.asin_or_sku,
        marketplace: row.marketplace,
        updatedAt: row.updated_at,
      };
    }

    const rawGroupAsins = [...new Set(sorted.map((r) => r.asin_or_sku))];
    const tags = [
      ...new Set(
        [
          ...primary.title.toLowerCase().split(/[^a-z0-9]+/),
          brand.toLowerCase(),
          primary.category.toLowerCase(),
          ...rawGroupAsins.map((id) => id.toLowerCase()),
        ].filter((token) => token.length >= 2),
      ),
    ];

    return {
      id: primary.asin_or_sku,
      canonicalId: primary.asin_or_sku,
      rawGroupAsins,
      name: primary.title,
      brand,
      variant,
      subtitle: `${brand} · ${variant}`,
      category: primary.category,
      channels: [primary.category],
      specifications: specs,
      tags,
      imageUrl: imageRow?.image_url ?? null,
      svgId: pickFallbackSvg(primary.title, primary.category),
      storePriceMap,
      offerMetaMap,
    };
  });
}

export function buildProductFromDetail(detail: ApiProductDetailResponse): Product {
  const grouped = groupApiRowsToProducts(
    detail.comparisons.length > 0 ? detail.comparisons : [detail.product],
  );
  return grouped[0] ?? groupApiRowsToProducts([detail.product])[0];
}

// TODO(backend): Replace with GET ${API_BASE_URL}/api/v1/search?q=&category= once live catalogue API is wired.
// Each product supports `imageUrl` (real CDN URL) with automatic fallback to `svgId`, plus per-store `offerMetaMap`.
export const productsData: readonly Product[] = [
  {
    id: 's24fe-graphite',
    name: 'Samsung Galaxy S24 FE',
    brand: 'Samsung',
    variant: '128GB | Graphite',
    subtitle: 'Samsung · 128GB · Graphite',
    category: 'Smartphones',
    channels: ['Electronics'],
    specifications: ['128GB', 'Graphite', '5G'],
    tags: ['phone', 'mobile', 'galaxy', 's24', 'samsung'],
    imageUrl: null,
    svgId: 'phone-graphite',
    storePriceMap: { Amazon: 34999, Flipkart: 35499, Croma: 35990, 'Reliance Digital': 36499 },
    offerMetaMap: {
      Amazon: { deliveryEta: 'Tomorrow', inStock: true, lastUpdated: 'Updated 4m ago' },
      Flipkart: { deliveryEta: '2 days', inStock: true, lastUpdated: 'Updated 8m ago' },
      Croma: { deliveryEta: '2 days', inStock: true, lastUpdated: 'Updated 12m ago' },
      'Reliance Digital': { deliveryEta: '3 days', inStock: false, lastUpdated: 'Updated 19m ago' },
    },
  },
  {
    id: 's24fe-blue',
    name: 'Samsung Galaxy S24 FE',
    brand: 'Samsung',
    variant: '128GB | Blue',
    subtitle: 'Samsung · 128GB · Blue',
    category: 'Smartphones',
    channels: ['Electronics'],
    specifications: ['128GB', 'Blue', '5G'],
    tags: ['phone', 'mobile', 'galaxy', 's24', 'samsung'],
    imageUrl: null,
    svgId: 'phone-blue',
    storePriceMap: { Amazon: 35499, Flipkart: 35999, Croma: 36490, 'Reliance Digital': 36999 },
    offerMetaMap: {
      Croma: { deliveryEta: '3 days', inStock: false, lastUpdated: 'Updated 21m ago' },
    },
  },
  {
    id: 's24fe-mint',
    name: 'Samsung Galaxy S24 FE',
    brand: 'Samsung',
    variant: '256GB | Mint',
    subtitle: 'Samsung · 256GB · Mint',
    category: 'Smartphones',
    channels: ['Electronics'],
    specifications: ['256GB', 'Mint', '5G'],
    tags: ['phone', 'mobile', 'galaxy', 's24', 'samsung'],
    imageUrl: null,
    svgId: 'phone-mint',
    storePriceMap: { Amazon: 41999, Flipkart: 42499, Croma: 42990, 'Reliance Digital': 43499 },
  },
  {
    id: 's24fe-white',
    name: 'Samsung Galaxy S24 FE',
    brand: 'Samsung',
    variant: '256GB | White',
    subtitle: 'Samsung · 256GB · White',
    category: 'Smartphones',
    channels: ['Electronics'],
    specifications: ['256GB', 'White', '5G'],
    tags: ['phone', 'mobile', 'galaxy', 's24', 'samsung'],
    imageUrl: null,
    svgId: 'phone-white',
    storePriceMap: { Amazon: 42499, Flipkart: 42999, Croma: 43490, 'Reliance Digital': 44999 },
  },
  {
    id: 'buds-fe-graphite',
    name: 'Samsung Galaxy Buds FE',
    brand: 'Samsung',
    variant: 'Graphite | Active Noise Cancelling',
    subtitle: 'Samsung · Graphite · ANC',
    category: 'Audio',
    channels: ['Electronics'],
    specifications: ['Graphite', 'ANC', 'TWS'],
    tags: ['earbuds', 'audio', 'tws', 'headphones', 'buds'],
    imageUrl: null,
    svgId: 'buds-fe',
    storePriceMap: { Amazon: 7499, Flipkart: 7799, Croma: 7999, 'Reliance Digital': 8199 },
    offerMetaMap: {
      Amazon: { deliveryEta: 'Tomorrow', inStock: true, lastUpdated: 'Updated 5m ago' },
      Flipkart: { deliveryEta: '2 days', inStock: false, lastUpdated: 'Updated 15m ago' },
    },
  },
  {
    id: 'iphone-16-ultra',
    name: 'Apple iPhone 16',
    brand: 'Apple',
    variant: '128GB | Ultramarine',
    subtitle: 'Apple · 128GB · Ultramarine',
    category: 'Smartphones',
    channels: ['Electronics'],
    specifications: ['128GB', 'Ultramarine', '5G'],
    tags: ['iphone', 'apple', 'ios', 'phone', 'mobile'],
    imageUrl: null,
    svgId: 'phone-iphone16',
    storePriceMap: { Amazon: 74900, Flipkart: 75400, Croma: 75900, 'Reliance Digital': 76400 },
    offerMetaMap: {
      Amazon: { deliveryEta: 'Tomorrow', inStock: true, lastUpdated: 'Updated 3m ago' },
      Flipkart: { deliveryEta: '2 days', inStock: true, lastUpdated: 'Updated 7m ago' },
      Croma: { deliveryEta: 'Same day', inStock: true, lastUpdated: 'Updated 10m ago' },
      'Reliance Digital': { deliveryEta: '3 days', inStock: false, lastUpdated: 'Updated 24m ago' },
    },
  },
  {
    id: 'oneplus-12-emerald',
    name: 'OnePlus 12',
    brand: 'OnePlus',
    variant: '256GB | Flowy Emerald',
    subtitle: 'OnePlus · 256GB · Flowy Emerald',
    category: 'Smartphones',
    channels: ['Electronics'],
    specifications: ['256GB', 'Flowy Emerald', '5G'],
    tags: ['oneplus', 'android', 'phone', 'mobile'],
    imageUrl: null,
    svgId: 'phone-oneplus12',
    storePriceMap: { Amazon: 59999, Flipkart: 60499, Croma: 60999, 'Reliance Digital': 61499 },
  },
  {
    id: 'xiaomi-14-jade',
    name: 'Xiaomi 14',
    brand: 'Xiaomi',
    variant: '512GB | Jade Green',
    subtitle: 'Xiaomi · 512GB · Jade Green',
    category: 'Smartphones',
    channels: ['Electronics'],
    specifications: ['512GB', 'Jade Green', '5G'],
    tags: ['xiaomi', 'mi', 'phone', 'mobile'],
    imageUrl: null,
    svgId: 'phone-xiaomi14',
    storePriceMap: { Amazon: 54999, Flipkart: 55499, Croma: 55999, 'Reliance Digital': 56999 },
  },
  {
    id: 'aashirvaad-atta-5kg',
    name: 'Aashirvaad Shudh Chakki Atta',
    brand: 'Aashirvaad',
    variant: '5 kg | Whole Wheat Atta',
    subtitle: 'Aashirvaad · 5 kg · Whole Wheat',
    category: 'Groceries',
    channels: ['Groceries', 'Quick Commerce'],
    specifications: ['5 kg', 'Whole Wheat'],
    tags: ['wheat', 'atta', 'flour', 'chakki', 'grocery'],
    imageUrl: null,
    svgId: 'grain-bag',
    storePriceMap: { Amazon: 279, Flipkart: 269, BigBasket: 265, Blinkit: 279, Zepto: 275, 'Swiggy Instamart': 279 },
    offerMetaMap: {
      Blinkit: { deliveryEta: '12 mins', inStock: true, lastUpdated: 'Updated 2m ago' },
      Zepto: { deliveryEta: '10 mins', inStock: true, lastUpdated: 'Updated 3m ago' },
      'Swiggy Instamart': { deliveryEta: '18 mins', inStock: false, lastUpdated: 'Updated 6m ago' },
    },
  },
  {
    id: 'fortune-atta-5kg',
    name: 'Fortune Chakki Fresh Atta',
    brand: 'Fortune',
    variant: '5 kg | Whole Wheat Atta',
    subtitle: 'Fortune · 5 kg · Whole Wheat',
    category: 'Groceries',
    channels: ['Groceries', 'Quick Commerce'],
    specifications: ['5 kg', 'Whole Wheat'],
    tags: ['wheat', 'atta', 'flour', 'chakki', 'grocery'],
    imageUrl: null,
    svgId: 'grain-bag',
    storePriceMap: { Amazon: 265, Flipkart: 259, BigBasket: 255, Blinkit: 269, Zepto: 265, 'Swiggy Instamart': 269 },
  },
  {
    id: 'organic-whole-wheat-1kg',
    name: 'Organic Whole Wheat Grains',
    brand: 'Organic Tattva',
    variant: '1 kg | Whole Wheat Grain',
    subtitle: 'Organic Tattva · 1 kg · Whole Wheat',
    category: 'Groceries',
    channels: ['Groceries'],
    specifications: ['1 kg', 'Whole Wheat', 'Organic'],
    tags: ['wheat', 'grain', 'whole grain', 'organic'],
    imageUrl: null,
    svgId: 'grain-bag',
    storePriceMap: { Amazon: 115, Flipkart: 109, BigBasket: 112 },
  },
  {
    id: 'india-gate-basmati-5kg',
    name: 'India Gate Classic Basmati Rice',
    brand: 'India Gate',
    variant: '5 kg | Basmati Rice',
    subtitle: 'India Gate · 5 kg · Basmati',
    category: 'Groceries',
    channels: ['Groceries', 'Quick Commerce'],
    specifications: ['5 kg', 'Basmati'],
    tags: ['rice', 'basmati', 'grocery'],
    imageUrl: null,
    svgId: 'rice-bag',
    storePriceMap: { Amazon: 699, Flipkart: 689, BigBasket: 675, Blinkit: 719, Zepto: 709, 'Swiggy Instamart': 715 },
    offerMetaMap: {
      Zepto: { deliveryEta: '11 mins', inStock: false, lastUpdated: 'Updated 4m ago' },
    },
  },
  {
    id: 'dettol-sanitizer-500ml',
    name: 'Dettol Original Hand Sanitizer',
    brand: 'Dettol',
    variant: '500 ml | Aloe Vera',
    subtitle: 'Dettol · 500 ml · Hand Sanitizer',
    category: 'Pharmacy',
    channels: ['Pharmacy', 'Quick Commerce'],
    specifications: ['500 ml', 'Hand Sanitizer'],
    tags: ['sanitizer', 'handwash', 'hygiene', 'pharmacy'],
    imageUrl: null,
    svgId: 'sanitizer-bottle',
    storePriceMap: { Amazon: 199, Flipkart: 189, 'Tata 1mg': 205, PharmEasy: 195, 'Apollo Pharmacy': 199, Netmeds: 189, Blinkit: 209, Zepto: 205 },
    offerMetaMap: {
      Netmeds: { deliveryEta: '3 days', inStock: false, lastUpdated: 'Updated 17m ago' },
      'Apollo Pharmacy': { deliveryEta: '2 hrs', inStock: true, lastUpdated: 'Updated 4m ago' },
    },
  },
  {
    id: 'dr-morepen-thermometer',
    name: 'Dr Morepen Digital Thermometer',
    brand: 'Dr Morepen',
    variant: 'MT-100 | Digital',
    subtitle: 'Dr Morepen · MT-100 · Digital Thermometer',
    category: 'Pharmacy',
    channels: ['Pharmacy'],
    specifications: ['Digital', 'Thermometer'],
    tags: ['thermometer', 'temperature', 'digital', 'pharmacy'],
    imageUrl: null,
    svgId: 'thermometer-icon',
    storePriceMap: { Amazon: 175, Flipkart: 169, 'Tata 1mg': 179, PharmEasy: 185, 'Apollo Pharmacy': 180, Netmeds: 172 },
  },
  {
    id: 'cbc-blood-test',
    name: 'Complete Blood Count (CBC)',
    brand: 'Diagnostics',
    variant: 'Blood Test | Home Collection',
    subtitle: 'Diagnostics · CBC · Home Collection',
    category: 'Lab Tests',
    channels: ['Lab Tests'],
    specifications: ['Blood Test', 'Home Collection'],
    tags: ['cbc', 'complete blood count', 'blood test', 'lab', 'diagnostic'],
    imageUrl: null,
    svgId: 'lab-test-icon',
    storePriceMap: { 'Tata 1mg Labs': 349, 'Apollo 24|7': 399, 'PharmEasy Diagnostics': 329, Metropolis: 399 },
    offerMetaMap: {
      Metropolis: { deliveryEta: 'Slots full today', inStock: false, lastUpdated: 'Updated 12m ago' },
    },
  },
  {
    id: 'hba1c-test',
    name: 'HbA1c Diabetes Test',
    brand: 'Diagnostics',
    variant: 'Blood Test | Home Collection',
    subtitle: 'Diagnostics · HbA1c · Home Collection',
    category: 'Lab Tests',
    channels: ['Lab Tests'],
    specifications: ['Blood Test', 'Home Collection', 'Diabetes'],
    tags: ['hba1c', 'diabetes', 'blood test', 'lab', 'diagnostic'],
    imageUrl: null,
    svgId: 'lab-test-icon',
    storePriceMap: { 'Tata 1mg Labs': 399, 'Apollo 24|7': 449, 'PharmEasy Diagnostics': 379, Metropolis: 450 },
  },
];

export const SCHEMA_PREVIEW_JSON = `{
  "product_id": "s24fe-graphite",
  "canonical_title": "Samsung Galaxy S24 FE (128GB, Graphite)",
  "brand": "Samsung",
  "category": "Smartphones",
  "retailer": "amazon",
  "price_inr": 34999,
  "delivery_inr": 49,
  "in_stock": true,
  "region_pincode": "400710",
  "captured_at_utc": "2026-12-14T15:00:00.000Z"
}`;

export function getOfferMeta(product: Product, store: RetailerConfig): ProductOfferMeta {
  const override = product.offerMetaMap?.[store.key];
  return {
    deliveryEta: override?.deliveryEta ?? store.defaultEta,
    inStock: override?.inStock ?? true,
    lastUpdated: override?.lastUpdated ?? store.defaultLastUpdated,
    productUrl: override?.productUrl ?? null,
    mrp: override?.mrp ?? null,
    asinOrSku: override?.asinOrSku,
    marketplace: override?.marketplace ?? store.sqliteMarketplace ?? store.key,
    updatedAt: override?.updatedAt,
  };
}

export function getCategories(): readonly ShoppingCategory[] {
  return categories;
}

function getApiUrl(path: string): string {
  const base = API_BASE_URL.replace(/\/+$/, '');
  return base ? `${base}${path}` : path;
}

/**
 * Fetch configured retailers.
 */
export async function getRetailers(): Promise<RetailerConfig[]> {
  return [...retailersConfig];
}

/**
 * Fetch live catalogue rows from local SQLite `/api/products` and group multi-store offers.
 */
export async function getProducts(signal?: AbortSignal): Promise<Product[]> {
  const res = await fetch(getApiUrl('/api/products'), {
    cache: 'no-store',
    signal,
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch products (${res.status})`);
  }
  const data = (await res.json()) as { products?: ApiProductRow[] };
  return groupApiRowsToProducts(Array.isArray(data.products) ? data.products : []);
}

/**
 * Search products by free-text query and shopping category via `/api/products`.
 */
export async function searchProducts(
  params: SearchProductsParams,
  signal?: AbortSignal,
): Promise<Product[]> {
  const qs = new URLSearchParams();
  if (params.query?.trim()) qs.set('q', params.query.trim());
  if (params.category && params.category !== 'All Shopping') {
    qs.set('category', params.category);
  }
  const queryString = qs.toString();
  const res = await fetch(getApiUrl(`/api/products${queryString ? `?${queryString}` : ''}`), {
    cache: 'no-store',
    signal,
  });
  if (!res.ok) {
    throw new Error(`Failed to search products (${res.status})`);
  }
  const data = (await res.json()) as { products?: ApiProductRow[] };
  return groupApiRowsToProducts(Array.isArray(data.products) ? data.products : []);
}

/**
 * Fetch single product detail, multi-store comparisons, and 1M/3M/6M/1Y price history.
 */
export async function getProductDetailFromApi(
  asinOrId: string,
  signal?: AbortSignal,
): Promise<ApiProductDetailResponse | null> {
  const cleanId = asinOrId.trim();
  if (!cleanId) return null;
  const res = await fetch(getApiUrl(`/api/products/${encodeURIComponent(cleanId)}`), {
    cache: 'no-store',
    signal,
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Failed to fetch product detail (${res.status})`);
  }
  return (await res.json()) as ApiProductDetailResponse;
}

/**
 * Fetch single canonical product detail & offers from `/api/products/[asinOrId]`.
 */
export async function getProductById(productId: string, signal?: AbortSignal): Promise<Product | null> {
  const detail = await getProductDetailFromApi(productId, signal);
  if (detail) return buildProductFromDetail(detail);
  return productsData.find((p) => p.id === productId) ?? null;
}

/**
 * Load persisted theme, enabled stores, and active PIN code from `GET /api/settings`.
 */
export async function fetchLocalSettings(signal?: AbortSignal): Promise<ApiSettingsResponse | null> {
  const res = await fetch(getApiUrl('/api/settings'), {
    cache: 'no-store',
    signal,
  });
  if (!res.ok) return null;
  return (await res.json()) as ApiSettingsResponse;
}

/**
 * Persist updated theme, enabled stores, and/or active PIN code via `PUT /api/settings`.
 */
export async function saveLocalSettings(
  payload: UpdateSettingsPayload,
): Promise<ApiSettingsResponse | null> {
  const res = await fetch(getApiUrl('/api/settings'), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) return null;
  return (await res.json()) as ApiSettingsResponse;
}

/**
 * Sync user onboarding / profile metadata (including `joinedSince` and `classification`).
 * TODO(backend): POST to `${API_BASE_URL}/api/v1/users/profile` once accounts are enabled.
 */
export async function syncUserProfile(
  payload: UserProfileSyncPayload,
): Promise<{ synced: boolean; payload: UserProfileSyncPayload }> {
  return { synced: false, payload };
}

const RESERVED_HANDLES = new Set([
  'daam',
  'admin',
  'support',
  'aarav',
  'official',
  'help',
  'root',
  'api',
]);

/**
 * Live username availability check used in 1st-timer onboarding and Profile Edit.
 * Mock implementation treats reserved handles (`daam`, `admin`, `support`, `aarav`) as taken.
 *
 * TODO(backend): Replace with `GET ${API_BASE_URL}/api/v1/users/check-handle?handle=${encodeURIComponent(clean)}`
 * backed by a unique lowercase index on the users table.
 */
export async function checkUsernameAvailability(
  rawHandle: string,
  currentHandle?: string,
): Promise<UsernameCheckResult> {
  const clean = rawHandle.trim().replace(/^@+/, '').toLowerCase();
  const cleanCurrent = currentHandle?.trim().replace(/^@+/, '').toLowerCase() ?? '';

  await new Promise((resolve) => setTimeout(resolve, 220));

  if (!clean) {
    return { available: false, reason: 'Username is required' };
  }
  if (clean.length < 2) {
    return { available: false, reason: 'Minimum 2 characters' };
  }
  if (!/^[a-z0-9._-]+$/.test(clean)) {
    return { available: false, reason: 'Use letters, numbers, ., _, or -' };
  }
  if (cleanCurrent && clean === cleanCurrent) {
    return { available: true };
  }
  if (RESERVED_HANDLES.has(clean)) {
    return { available: false, reason: 'Already taken' };
  }
  return { available: true };
}

/**
 * Optional Google Sign-In flow (mock-ready for local UI testing).
 *
 * TODO(backend): Replace with real Google OAuth 2.0 / PKCE flow
 * (`GET ${API_BASE_URL}/api/v1/auth/google` -> session cookie / verified ID token).
 */
export async function signInWithGoogle(): Promise<GoogleAuthUser> {
  await new Promise((resolve) => setTimeout(resolve, 260));
  return {
    email: 'shopper.demo@gmail.com',
    name: 'Daam Shopper',
  };
}

/**
 * Sign out of the optional Google session (mock-ready).
 *
 * TODO(backend): Replace with `POST ${API_BASE_URL}/api/v1/auth/logout` to revoke session.
 */
export async function signOutGoogle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 120));
}

/**
 * Resolve a public Daam Pass profile by handle for `/u/[handle]`.
 * Falls back to compact QR query params (`?n=&b=&j=&t=`) and optional local profile state
 * until the backend user database is wired.
 *
 * TODO(backend): Replace with `GET ${API_BASE_URL}/api/v1/users/${cleanHandle}`.
 */
export async function getPublicProfile(
  rawHandle: string,
  queryFallback?: PublicProfileQueryFallback,
  localProfile?: PublicProfile | null,
): Promise<PublicProfile> {
  const cleanHandle = decodeURIComponent(rawHandle || 'guest')
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '') || 'guest';
  const formattedHandle = `@${cleanHandle}`;

  const qName = queryFallback?.n?.trim();
  const qBio = queryFallback?.b?.trim();
  const qJoined = queryFallback?.j?.trim();
  const qClassification = queryFallback?.t?.trim() as UserClassification | undefined;

  const localClean = localProfile?.handle
    ?.replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
  const matchesLocal = Boolean(localProfile && localClean === cleanHandle);

  const name =
    qName ||
    (matchesLocal ? localProfile?.name : undefined) ||
    cleanHandle
      .split(/[._-]+/)
      .filter(Boolean)
      .map((part) => part[0].toUpperCase() + part.slice(1))
      .join(' ') ||
    'Daam Shopper';

  const initials =
    (matchesLocal && localProfile?.presetInitials) ||
    name
      .split(/\s+/)
      .map((s) => s[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() ||
    'DA';

  return {
    name,
    handle: formattedHandle,
    bio:
      qBio ||
      (matchesLocal ? localProfile?.bio : undefined) ||
      'Comparing prices and building smarter baskets on Daam.',
    joinedSince:
      qJoined || (matchesLocal ? localProfile?.joinedSince : undefined) || 'December 2026',
    classification:
      qClassification || (matchesLocal ? localProfile?.classification : undefined),
    avatarDataUrl: matchesLocal ? localProfile?.avatarDataUrl : undefined,
    presetInitials: initials,
    presetBg: (matchesLocal && localProfile?.presetBg) || '#0c0d10',
    accentIndex: (matchesLocal && localProfile?.accentIndex) || 0,
  };
}

/**
 * Convert live SQLite `priceHistory` (for a given store & timeframe) into chart points,
 * falling back cleanly to a flat current-price series when a single snapshot exists.
 */
export function getProductPriceHistory(
  product: Product,
  storeKey: string,
  timeframe: TimeframePeriod,
  fallbackPrice = 1000,
  detail?: ApiProductDetailResponse | null,
): PriceHistoryPoint[] {
  const marketplaceKey = resolveApiMarketplaceForRetailer(storeKey);
  if (detail) {
    const tfBucket = detail.priceHistory.timeframes[timeframe] ?? {};
    const allBucket = detail.priceHistory.byMarketplace ?? {};
    const matchKey = (bucket: Record<string, ApiPriceSnapshotPoint[]>) =>
      Object.keys(bucket).find(
        (k) => k.toLowerCase() === marketplaceKey.toLowerCase() || k.toLowerCase() === storeKey.toLowerCase(),
      );

    const tfKey = matchKey(tfBucket);
    const allKey = matchKey(allBucket);
    const rawSeries =
      (tfKey ? tfBucket[tfKey] : undefined) ??
      (allKey ? allBucket[allKey] : undefined) ??
      [];

    if (rawSeries.length >= 2) {
      return rawSeries.map((pt, i) => ({
        index: i,
        price: pt.price,
        timestamp: pt.captured_at,
        label: formatShortDate(pt.captured_at),
      }));
    }
    if (rawSeries.length === 1) {
      const only = rawSeries[0];
      const lbl = formatShortDate(only.captured_at) || 'Now';
      return [
        { index: 0, price: only.price, timestamp: only.captured_at, label: lbl },
        { index: 1, price: only.price, timestamp: only.captured_at, label: 'Latest' },
      ];
    }
  }

  const storePrice = product.storePriceMap[storeKey];
  const base = Number.isFinite(storePrice) ? storePrice : fallbackPrice;
  return [
    { index: 0, price: base, label: 'Tracked' },
    { index: 1, price: base, label: 'Latest' },
  ];
}

/**
 * Build downloadable open-data price index snapshot rows.
 * TODO(backend): Connect to Cloudflare R2 / `GET ${API_BASE_URL}/api/v1/export/daily` snapshots
 * (and aggregate stats from `GET ${API_BASE_URL}/api/v1/stats`).
 */
export function buildSnapshotRows(
  period: SnapshotPeriod,
  activePin = '400710',
): PriceSnapshotRow[] {
  const multiplier = period === 'weekly' ? 1 : period === 'monthly' ? 3 : 6;
  const rows: PriceSnapshotRow[] = [];
  const now = new Date('2026-12-14T15:00:00Z').getTime();

  for (let step = 0; step < multiplier; step++) {
    const stepDays = period === 'weekly' ? 1 : period === 'monthly' ? 10 : 60;
    const ts = new Date(now - step * 86400000 * stepDays).toISOString();
    for (const prod of productsData) {
      for (const [storeName, basePrice] of Object.entries(prod.storePriceMap)) {
        const storeObj = retailersConfig.find((r) => r.key === storeName);
        const drift = step === 0 ? 0 : (((step * 13 + prod.id.length) % 5) - 2) * 50;
        const meta = storeObj ? getOfferMeta(prod, storeObj) : { inStock: true };
        rows.push({
          product_id: prod.id,
          canonical_title: `${prod.name} (${prod.variant.replace(' | ', ', ')})`,
          brand: prod.brand,
          category: prod.category,
          retailer: storeName.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
          price_inr: Math.max(49, basePrice + drift),
          delivery_inr: storeObj ? storeObj.deliveryCharge : 0,
          in_stock: meta.inStock,
          region_pincode: activePin,
          captured_at_utc: ts,
        });
      }
    }
  }
  return rows;
}

/**
 * Persist uninstall feedback locally.
 * TODO(backend): POST to `${API_BASE_URL}/api/v1/feedback` (or `/api/v1/report` on `origin/Dev/website`).
 */
export function submitFeedbackRecord(
  entry: FeedbackSubmission,
  storageKey: string,
): FeedbackResponse {
  try {
    const existingRaw = localStorage.getItem(storageKey) || '[]';
    const existing: unknown = JSON.parse(existingRaw);
    const submissions = Array.isArray(existing) ? existing : [];
    submissions.push(entry);
    localStorage.setItem(storageKey, JSON.stringify(submissions.slice(-50)));
    return { success: true, storage: 'device' };
  } catch {
    return { success: true, storage: 'session' };
  }
}
