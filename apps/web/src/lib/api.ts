/**
 * Daam Frontend Data & API Service Layer
 *
 * All mock catalogue arrays (`categories`, `retailersConfig`, `productsData`) live here
 * behind strict TypeScript interfaces so backend endpoints can be swapped in cleanly.
 *
 * TODO(backend): Set `NEXT_PUBLIC_API_BASE_URL` (e.g. pointing to the Hono / Next.js API
 * on `origin/Dev/website` under `/api/v1/*`) and replace mock returns below with live `fetch()` calls.
 */

import type { CatalogSearchResponse, ProductDetailResponse } from '@daam/contracts';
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
}

export interface ProductOfferMeta {
  deliveryEta: string;
  inStock: boolean;
  lastUpdated: string;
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

// TODO(backend): Replace with GET ${API_BASE_URL}/api/v1/retailers when backend endpoint is ready.
export const retailersConfig: readonly RetailerConfig[] = [
  { key: 'Amazon', group: 'E-commerce', deliveryCharge: 49, searchUrl: 'https://www.amazon.in/s?k=', defaultEta: 'Tomorrow', defaultLastUpdated: 'Updated 6m ago', platformId: 'amazon_in' },
  { key: 'Flipkart', group: 'E-commerce', deliveryCharge: 40, searchUrl: 'https://www.flipkart.com/search?q=', defaultEta: '2 days', defaultLastUpdated: 'Updated 9m ago', platformId: 'flipkart' },
  { key: 'Croma', group: 'E-commerce', deliveryCharge: 0, searchUrl: 'https://www.croma.com/searchB?q=', defaultEta: '2 days', defaultLastUpdated: 'Updated 14m ago' },
  { key: 'Reliance Digital', group: 'E-commerce', deliveryCharge: 49, searchUrl: 'https://www.reliancedigital.in/search?q=', defaultEta: '3 days', defaultLastUpdated: 'Updated 18m ago' },
  { key: 'Blinkit', group: 'Quick Commerce', deliveryCharge: 25, searchUrl: 'https://blinkit.com/s/?q=', defaultEta: '12 mins', defaultLastUpdated: 'Updated 2m ago' },
  { key: 'Zepto', group: 'Quick Commerce', deliveryCharge: 25, searchUrl: 'https://www.zeptonow.com/search?query=', defaultEta: '10 mins', defaultLastUpdated: 'Updated 3m ago' },
  { key: 'Swiggy Instamart', group: 'Quick Commerce', deliveryCharge: 25, searchUrl: 'https://www.swiggy.com/instamart/search?custom_back=true&query=', defaultEta: '15 mins', defaultLastUpdated: 'Updated 4m ago' },
  { key: 'BigBasket', group: 'E-commerce', deliveryCharge: 30, searchUrl: 'https://www.bigbasket.com/ps/?q=', defaultEta: 'Tomorrow', defaultLastUpdated: 'Updated 11m ago' },
  { key: 'Tata 1mg', group: 'Pharma', deliveryCharge: 25, searchUrl: 'https://www.1mg.com/search/all?name=', defaultEta: 'Same day', defaultLastUpdated: 'Updated 7m ago' },
  { key: 'PharmEasy', group: 'Pharma', deliveryCharge: 30, searchUrl: 'https://pharmeasy.in/search/all?name=', defaultEta: 'Tomorrow', defaultLastUpdated: 'Updated 12m ago' },
  { key: 'Apollo Pharmacy', group: 'Pharma', deliveryCharge: 25, searchUrl: 'https://www.apollopharmacy.in/search-medicines/', defaultEta: '2 hrs', defaultLastUpdated: 'Updated 5m ago' },
  { key: 'Netmeds', group: 'Pharma', deliveryCharge: 25, searchUrl: 'https://www.netmeds.com/catalogsearch/result?q=', defaultEta: '2 days', defaultLastUpdated: 'Updated 16m ago' },
  { key: 'Tata 1mg Labs', group: 'Lab Tests', deliveryCharge: 0, searchUrl: 'https://www.1mg.com/labs/search?name=', defaultEta: 'Tomorrow, 7 AM', defaultLastUpdated: 'Updated 20m ago' },
  { key: 'Apollo 24|7', group: 'Lab Tests', deliveryCharge: 0, searchUrl: 'https://www.apollo247.com/lab-tests/search?query=', defaultEta: 'Next morning', defaultLastUpdated: 'Updated 15m ago' },
  { key: 'PharmEasy Diagnostics', group: 'Lab Tests', deliveryCharge: 0, searchUrl: 'https://pharmeasy.in/diagnostics/search?test=', defaultEta: 'Tomorrow, 8 AM', defaultLastUpdated: 'Updated 22m ago' },
  { key: 'Metropolis', group: 'Lab Tests', deliveryCharge: 0, searchUrl: 'https://www.metropolisindia.com/search?query=', defaultEta: 'Tomorrow, 7 AM', defaultLastUpdated: 'Updated 25m ago' },
];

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
  };
}

export function getCategories(): readonly ShoppingCategory[] {
  return categories;
}

/**
 * Fetch configured retailers.
 * TODO(backend): Replace with `fetch(\`${API_BASE_URL}/api/v1/retailers\`)`.
 */
export async function getRetailers(): Promise<RetailerConfig[]> {
  return [...retailersConfig];
}

export async function searchCatalog(params: {
  q?: string;
  category?: string;
  marketplace?: string;
  signal?: AbortSignal;
}): Promise<CatalogSearchResponse> {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.category && params.category !== 'All Shopping') {
    qs.set('category', params.category);
  }
  if (params.marketplace?.trim()) {
    qs.set('marketplace', params.marketplace.trim());
  }

  const query = qs.toString();
  const url = `${API_BASE_URL}/api/v1/products${query ? `?${query}` : ''}`;
  const res = await fetch(url, {
    cache: 'no-store',
    signal: params.signal,
  });

  if (!res.ok) {
    throw new Error(`Catalog search failed (${res.status})`);
  }

  return (await res.json()) as CatalogSearchResponse;
}

export async function getProducts(): Promise<Product[]> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/products`, { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as CatalogSearchResponse;
      if (Array.isArray(data.products) && data.products.length > 0) {
        return [...productsData];
      }
    }
  } catch {
    // Fall back to local catalogue snapshot when offline or unseeded.
  }
  return [...productsData];
}

export async function searchProducts(params: SearchProductsParams): Promise<Product[]> {
  try {
    const qs = new URLSearchParams();
    if (params.query) qs.set('q', params.query);
    if (params.category && params.category !== 'All Shopping') qs.set('category', params.category);
    const res = await fetch(`${API_BASE_URL}/api/v1/products?${qs.toString()}`, { cache: 'no-store' });
    if (res.ok) {
      await res.json() as CatalogSearchResponse;
    }
  } catch {
    // Fall back to local catalogue snapshot when offline or unseeded.
  }
  return [...productsData];
}

export async function fetchCatalogProductDetail(
  asinOrId: string,
): Promise<ProductDetailResponse | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/products/${encodeURIComponent(asinOrId)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as ProductDetailResponse;
  } catch {
    return null;
  }
}

/**
 * Fetch single canonical product detail & offers.
 * TODO(backend): Connect to `GET ${API_BASE_URL}/api/v1/product/${platform}/${id}`
 * (available on `origin/Dev/website` under `apps/web/app/api/v1/product/[platform]/[id]/route.ts`).
 */
export async function getProductById(productId: string): Promise<Product | null> {
  return productsData.find((p) => p.id === productId) ?? null;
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
 * Generate deterministic mock price-history series for chart rendering.
 * TODO(backend): Connect to `GET ${API_BASE_URL}/api/v1/product/${platform}/${id}` and read `history[]`.
 */
export function getProductPriceHistory(
  product: Product,
  storeKey: string,
  timeframe: TimeframePeriod,
  fallbackPrice = 1000,
): PriceHistoryPoint[] {
  const storePrice = product.storePriceMap[storeKey];
  const base = Number.isFinite(storePrice) ? storePrice : fallbackPrice;
  const count =
    timeframe === '1M' ? 6 : timeframe === '3M' ? 8 : timeframe === '6M' ? 10 : 12;
  const hash = product.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const points: PriceHistoryPoint[] = Array.from({ length: count }, (_, i) => ({
    index: i,
    price: base * (1 + (((i * 7 + hash) % 9) - 3) / 100),
  }));
  points[count - 1] = { index: count - 1, price: base };
  return points;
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
