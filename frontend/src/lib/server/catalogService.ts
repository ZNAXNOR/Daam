import fs from 'node:fs';
import { writeCsvMirror, type CsvMirrorResult } from './csvMirror';
import {
  DEFAULT_ACTIVE_PINCODE,
  DEFAULT_ENABLED_STORES,
  getDb,
  resolveCsvPath,
  resolveDbPath,
} from './sqliteDb';

export interface ProductRow {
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

interface RawProductRow extends Omit<ProductRow, 'in_stock'> {
  in_stock: number;
}

export interface PriceSnapshotPoint {
  id: number;
  price: number;
  captured_at: string;
}

export type TimeframeKey = '1M' | '3M' | '6M' | '1Y';

export interface ProductDetailResponse {
  product: ProductRow;
  canonicalKey: string;
  comparisons: ProductRow[];
  priceHistory: {
    byMarketplace: Record<string, PriceSnapshotPoint[]>;
    timeframes: Record<TimeframeKey, Record<string, PriceSnapshotPoint[]>>;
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

export interface SettingsRecord {
  id: number;
  theme: 'light' | 'dark';
  enabled_stores_json: string;
  enabled_stores: string[];
  active_pincode: string;
}

export interface IngestResult {
  success: boolean;
  action:
    | 'INSERTED_NEW'
    | 'INSERTED_PRICE_CHANGE'
    | 'UPDATED_METADATA'
    | 'SKIPPED_DEDUPLICATED'
    | 'REJECTED_ANOMALY';
  productId: string;
  snapshotAppended: boolean;
  product?: ProductRow;
  csvMirror?: CsvMirrorResult;
  error?: string;
}

export interface IngestOptions {
  /** Skip per-item CSV export inside batch loops so the caller can flush once at the end. */
  skipCsvMirror?: boolean;
}

const PLATFORM_TO_MARKETPLACE: Record<string, string> = {
  amazon_in: 'Amazon',
  amazon_com: 'Amazon',
  amazon_uk: 'Amazon',
  amazon_de: 'Amazon',
  amazon_ca: 'Amazon',
  amazon_jp: 'Amazon',
  amazon_au: 'Amazon',
  amazon: 'Amazon',
  flipkart: 'Flipkart',
  croma: 'Croma',
  reliance_digital: 'Reliance Digital',
  reliancedigital: 'Reliance Digital',
  blinkit: 'Blinkit',
  zepto: 'Zepto',
  swiggy_instamart: 'Swiggy Instamart',
  instamart: 'Swiggy Instamart',
  bigbasket: 'BigBasket',
  tata_1mg: 'Tata 1mg',
  '1mg': 'Tata 1mg',
  pharmeasy: 'PharmEasy',
  truemeds: 'Truemeds',
  netmeds: 'Netmeds',
  apollo_pharmacy: 'Apollo Pharmacy',
  orangelabs: 'OrangeLabs',
  orange_labs: 'OrangeLabs',
  orangehealth: 'OrangeLabs',
};

const CATEGORY_ALIASES: Record<string, string[]> = {
  'all shopping': [],
  all: [],
  'e-commerce': ['e-commerce', 'smartphones', 'electronics', 'audio'],
  ecommerce: ['e-commerce', 'smartphones', 'electronics', 'audio'],
  electronics: ['e-commerce', 'smartphones', 'electronics', 'audio'],
  smartphones: ['e-commerce', 'smartphones'],
  'quick commerce': ['quick commerce', 'groceries', 'grocery'],
  groceries: ['quick commerce', 'groceries', 'grocery'],
  pharma: ['pharma', 'pharmacy', 'medicines'],
  pharmacy: ['pharma', 'pharmacy', 'medicines'],
  'lab tests': ['lab tests', 'labs', 'diagnostics'],
  labs: ['lab tests', 'labs', 'diagnostics'],
};

const TIMEFRAME_DAYS: Record<TimeframeKey, number> = {
  '1M': 30,
  '3M': 90,
  '6M': 180,
  '1Y': 365,
};

function toProductRow(row: RawProductRow): ProductRow {
  return {
    ...row,
    in_stock: Boolean(row.in_stock),
  };
}

function formatLogTitle(title: string): string {
  const clean = title.replace(/\s+/g, ' ').trim();
  return clean.length > 100 ? `${clean.slice(0, 97)}...` : clean;
}

function formatLogPrice(price: number): string {
  return price.toLocaleString('en-IN');
}

export function formatCsvLogSuffix(csvMirror?: CsvMirrorResult): string {
  if (!csvMirror) return 'CSV deferred (batch flush pending)';
  if (csvMirror.ok) return `CSV updated (${csvMirror.rowCount} total rows)`;
  if (csvMirror.fallbackWritten && csvMirror.fallbackPath) {
    return `CSV locked -> fallback ${csvMirror.fallbackPath} updated (${csvMirror.rowCount} total rows)`;
  }
  return `CSV warning: ${csvMirror.warning ?? 'write failed'}`;
}

export function normalizeMarketplaceName(input: string): string {
  const trimmed = input.trim();
  const key = trimmed.toLowerCase().replace(/[\s-]+/g, '_');
  return PLATFORM_TO_MARKETPLACE[key] ?? trimmed;
}

/**
 * Computes a normalized grouping key so offers for the same real-world item
 * across stores (e.g. "Apple iPhone 16 (128 GB) - Black" and "Apple iPhone 16 128GB Black")
 * cluster together in comparison views.
 */
export function computeCanonicalKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/(\d+)\s*(gb|tb|kg|gm|g|ml|l|mg)\b/g, '$1$2')
    .replace(/\b(tablets?|tabs?|capsules?|caps?|pack of)\b/g, (m) =>
      m === 'tabs' || m === 'tab' ? 'tablet' : m === 'capsules' ? 'capsule' : m
    )
    .replace(/\b(complete blood count)\b/g, 'cbc')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function titlesShareCanonicalGroup(a: string, b: string): boolean {
  const keyA = computeCanonicalKey(a);
  const keyB = computeCanonicalKey(b);
  if (!keyA || !keyB) return false;
  if (keyA === keyB) return true;

  // Allow retailer titles with trailing noise (e.g., "Apple iPhone 16 128GB Black 5G Smartphone")
  // to group with the concise canonical title when core tokens overlap strongly.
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

export function getHealth() {
  const db = getDb();
  const productCountRow = db.prepare('SELECT COUNT(*) AS count FROM products').get() as { count: number };
  const snapshotCountRow = db
    .prepare('SELECT COUNT(*) AS count FROM price_snapshots')
    .get() as { count: number };
  const settingsRow = db
    .prepare('SELECT COUNT(*) AS count FROM user_settings')
    .get() as { count: number };

  const dbPath = resolveDbPath();
  const csvPath = resolveCsvPath();
  const csvExists = fs.existsSync(csvPath);

  return {
    status: 'ok',
    service: 'daam-local-trial',
    timestamp: new Date().toISOString(),
    database: {
      engine: 'node:sqlite',
      path: dbPath,
      products: Number(productCountRow.count),
      price_snapshots: Number(snapshotCountRow.count),
      user_settings: Number(settingsRow.count),
    },
    csvMirror: {
      path: csvPath,
      exists: csvExists,
      updatedAt: csvExists ? fs.statSync(csvPath).mtime.toISOString() : null,
    },
  };
}

export interface ListProductsFilter {
  q?: string | null;
  category?: string | null;
  asin?: string | null;
  marketplace?: string | null;
}

export function listProducts(filter: ListProductsFilter = {}): ProductRow[] {
  const db = getDb();
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (filter.asin && filter.asin.trim()) {
    conditions.push('LOWER(asin_or_sku) = LOWER(?)');
    params.push(filter.asin.trim());
  }

  if (filter.marketplace && filter.marketplace.trim()) {
    const normalized = normalizeMarketplaceName(filter.marketplace);
    conditions.push('(LOWER(marketplace) = LOWER(?) OR LOWER(marketplace) = LOWER(?))');
    params.push(filter.marketplace.trim(), normalized);
  }

  if (filter.category && filter.category.trim()) {
    const catLower = filter.category.trim().toLowerCase();
    const mapped = CATEGORY_ALIASES[catLower];
    if (mapped === undefined) {
      conditions.push('LOWER(category) = LOWER(?)');
      params.push(filter.category.trim());
    } else if (mapped.length > 0) {
      conditions.push(`LOWER(category) IN (${mapped.map(() => '?').join(', ')})`);
      params.push(...mapped);
    }
  }

  if (filter.q && filter.q.trim()) {
    const terms = filter.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    for (const term of terms) {
      const like = `%${term}%`;
      conditions.push(
        '(LOWER(title) LIKE ? OR LOWER(COALESCE(brand, \'\')) LIKE ? OR LOWER(asin_or_sku) LIKE ? OR LOWER(category) LIKE ? OR LOWER(marketplace) LIKE ?)'
      );
      params.push(like, like, like, like, like);
    }
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT id, asin_or_sku, title, brand, category, image_url, marketplace,
           current_price, mrp, delivery_eta, in_stock, product_url, updated_at
    FROM products
    ${whereSql}
    ORDER BY title ASC, in_stock DESC, current_price ASC
  `;
  const rows = db.prepare(sql).all(...params) as unknown as RawProductRow[];
  return rows.map(toProductRow);
}

export function getProductDetail(asinOrId: string): ProductDetailResponse | null {
  const db = getDb();
  const decoded = decodeURIComponent(asinOrId).trim();
  if (!decoded) return null;

  let target: RawProductRow | undefined;

  if (/^\d+$/.test(decoded)) {
    target = db
      .prepare('SELECT * FROM products WHERE id = ? LIMIT 1')
      .get(Number(decoded)) as unknown as RawProductRow | undefined;
  }

  if (!target) {
    target = db
      .prepare('SELECT * FROM products WHERE LOWER(asin_or_sku) = LOWER(?) ORDER BY current_price ASC LIMIT 1')
      .get(decoded) as unknown as RawProductRow | undefined;
  }

  if (!target) {
    const allRows = db.prepare('SELECT * FROM products').all() as unknown as RawProductRow[];
    const needle = computeCanonicalKey(decoded);
    target = allRows.find(
      (r) =>
        computeCanonicalKey(r.title) === needle ||
        computeCanonicalKey(r.asin_or_sku) === needle ||
        computeCanonicalKey(r.title).includes(needle)
    );
  }

  if (!target) return null;

  const allCandidates = db.prepare('SELECT * FROM products').all() as unknown as RawProductRow[];
  const groupRows = allCandidates
    .filter(
      (candidate) =>
        candidate.id === target.id ||
        candidate.asin_or_sku.toLowerCase() === target.asin_or_sku.toLowerCase() ||
        titlesShareCanonicalGroup(candidate.title, target.title)
    )
    .sort((a, b) => {
      if (a.in_stock !== b.in_stock) return b.in_stock - a.in_stock;
      return a.current_price - b.current_price;
    });

  const groupIds = groupRows.map((r) => r.id);
  const placeholders = groupIds.map(() => '?').join(', ');
  const oneYearCutoff = new Date(Date.now() - TIMEFRAME_DAYS['1Y'] * 86_400_000).toISOString();

  const snapshotRows = db
    .prepare(
      `SELECT id, product_id, marketplace, price, captured_at
       FROM price_snapshots
       WHERE product_id IN (${placeholders}) AND captured_at >= ?
       ORDER BY captured_at ASC, id ASC`
    )
    .all(...groupIds, oneYearCutoff) as unknown as Array<{
    id: number;
    product_id: number;
    marketplace: string;
    price: number;
    captured_at: string;
  }>;

  const byMarketplace: Record<string, PriceSnapshotPoint[]> = {};
  for (const snap of snapshotRows) {
    if (!byMarketplace[snap.marketplace]) {
      byMarketplace[snap.marketplace] = [];
    }
    byMarketplace[snap.marketplace].push({
      id: snap.id,
      price: snap.price,
      captured_at: snap.captured_at,
    });
  }

  const nowMs = Date.now();
  const timeframes = {} as Record<TimeframeKey, Record<string, PriceSnapshotPoint[]>>;
  for (const key of ['1M', '3M', '6M', '1Y'] as const) {
    const cutoffIso = new Date(nowMs - TIMEFRAME_DAYS[key] * 86_400_000).toISOString();
    const bucket: Record<string, PriceSnapshotPoint[]> = {};
    for (const [marketplace, points] of Object.entries(byMarketplace)) {
      const filtered = points.filter((pt) => pt.captured_at >= cutoffIso);
      if (filtered.length > 0) {
        bucket[marketplace] = filtered;
      } else if (points.length > 0) {
        // Ensure a store always shows at least its latest known point for short windows.
        bucket[marketplace] = [points[points.length - 1]];
      }
    }
    timeframes[key] = bucket;
  }

  const comparisons = groupRows.map(toProductRow);
  const inStockOffers = comparisons.filter((c) => c.in_stock);
  const pricePool = inStockOffers.length > 0 ? inStockOffers : comparisons;
  const lowestOffer = pricePool.reduce((best, cur) =>
    cur.current_price < best.current_price ? cur : best
  );
  const allPrices = comparisons.map((c) => c.current_price);
  const highestPrice = Math.max(...allPrices);
  const avgPrice =
    Math.round((allPrices.reduce((sum, p) => sum + p, 0) / allPrices.length) * 100) / 100;

  return {
    product: toProductRow(target),
    canonicalKey: computeCanonicalKey(target.title),
    comparisons,
    priceHistory: {
      byMarketplace,
      timeframes,
    },
    stats: {
      lowestPrice: lowestOffer.current_price,
      highestPrice,
      averagePrice: avgPrice,
      lowestMarketplace: lowestOffer.marketplace,
      storeCount: comparisons.length,
      snapshotCount: snapshotRows.length,
    },
  };
}

function parseBooleanInput(val: unknown, fallback = true): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  if (typeof val === 'string') {
    const low = val.trim().toLowerCase();
    if (low === 'false' || low === '0' || low === 'no') return false;
    if (low === 'true' || low === '1' || low === 'yes') return true;
  }
  return fallback;
}

function inferCategoryFromInput(raw: Record<string, unknown>, marketplace: string): string {
  if (typeof raw.category === 'string' && raw.category.trim()) {
    return raw.category.trim();
  }
  if (Array.isArray(raw.categoryPath) && raw.categoryPath.length > 0) {
    const first = String(raw.categoryPath[0] ?? '').trim();
    if (first) return first;
  }
  const m = marketplace.toLowerCase();
  if (['zepto', 'blinkit', 'swiggy instamart'].includes(m)) return 'Quick Commerce';
  if (['tata 1mg', 'pharmeasy', 'truemeds', 'netmeds', 'apollo pharmacy'].includes(m)) return 'Pharma';
  if (['orangelabs'].includes(m)) return 'Lab Tests';
  return 'E-commerce';
}

function parseTimestampIso(input: unknown): string {
  if (typeof input === 'number' && Number.isFinite(input) && input > 0) {
    return new Date(input).toISOString();
  }
  if (typeof input === 'string' && input.trim()) {
    const parsed = Date.parse(input);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return new Date().toISOString();
}

export function ingestProduct(
  rawBody: unknown,
  options: IngestOptions = {}
): { status: number; body: IngestResult } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    console.warn('[DAAM API] Rejected "unknown" — request body must be a JSON object.');
    return {
      status: 400,
      body: {
        success: false,
        action: 'REJECTED_ANOMALY',
        productId: '',
        snapshotAppended: false,
        error: 'Request body must be a JSON object.',
      },
    };
  }

  const raw = rawBody as Record<string, unknown>;
  const asinOrSku = String(raw.asin_or_sku ?? raw.productId ?? raw.sku ?? '').trim();
  const title = String(raw.title ?? '').trim();
  const rawMarketplace = String(raw.marketplace ?? raw.platform ?? 'Amazon').trim();
  const marketplace = normalizeMarketplaceName(rawMarketplace);
  const priceNum = Number(raw.current_price ?? raw.dealPrice ?? raw.price);
  const rawMrp = raw.mrp ?? raw.listPrice;
  const mrpNum = rawMrp !== undefined && rawMrp !== null && rawMrp !== '' ? Number(rawMrp) : null;

  if (!asinOrSku || !title || !marketplace) {
    const error = 'asin_or_sku (or productId), title, and marketplace (or platform) are required.';
    console.warn(`[DAAM API] Rejected "${asinOrSku || 'unknown'}" — ${error}`);
    return {
      status: 422,
      body: {
        success: false,
        action: 'REJECTED_ANOMALY',
        productId: asinOrSku,
        snapshotAppended: false,
        error,
      },
    };
  }

  if (!Number.isFinite(priceNum) || priceNum <= 0) {
    const error = 'current_price (or dealPrice) must be a positive number.';
    console.warn(`[DAAM API] Rejected "${asinOrSku}" — ${error}`);
    return {
      status: 422,
      body: {
        success: false,
        action: 'REJECTED_ANOMALY',
        productId: asinOrSku,
        snapshotAppended: false,
        error,
      },
    };
  }

  if (mrpNum !== null && (!Number.isFinite(mrpNum) || mrpNum <= 0)) {
    const error = 'mrp must be a positive number when provided.';
    console.warn(`[DAAM API] Rejected "${asinOrSku}" — ${error}`);
    return {
      status: 422,
      body: {
        success: false,
        action: 'REJECTED_ANOMALY',
        productId: asinOrSku,
        snapshotAppended: false,
        error,
      },
    };
  }

  if (mrpNum !== null && priceNum > mrpNum * 1.05) {
    const error = 'Anomaly rejected: selling price exceeds MRP by more than 5%.';
    console.warn(
      `[DAAM API] Rejected "${asinOrSku}" — ${error} (price=₹${formatLogPrice(priceNum)}, mrp=₹${formatLogPrice(mrpNum)})`
    );
    return {
      status: 422,
      body: {
        success: false,
        action: 'REJECTED_ANOMALY',
        productId: asinOrSku,
        snapshotAppended: false,
        error,
      },
    };
  }

  const brand =
    typeof raw.brand === 'string' && raw.brand.trim() ? raw.brand.trim() : null;
  const category = inferCategoryFromInput(raw, marketplace);
  const imageUrl =
    typeof (raw.image_url ?? raw.imageUrl) === 'string' &&
    String(raw.image_url ?? raw.imageUrl).trim()
      ? String(raw.image_url ?? raw.imageUrl).trim()
      : null;
  const deliveryEta =
    typeof (raw.delivery_eta ?? raw.deliveryEta) === 'string' &&
    String(raw.delivery_eta ?? raw.deliveryEta).trim()
      ? String(raw.delivery_eta ?? raw.deliveryEta).trim()
      : null;
  const productUrl =
    typeof (raw.product_url ?? raw.productUrl) === 'string' &&
    String(raw.product_url ?? raw.productUrl).trim()
      ? String(raw.product_url ?? raw.productUrl).trim()
      : null;
  const inStock = parseBooleanInput(raw.in_stock ?? raw.inStock, true);
  const capturedAt = parseTimestampIso(raw.updated_at ?? raw.captured_at ?? raw.timestamp);

  const db = getDb();
  const existing = db
    .prepare(
      'SELECT * FROM products WHERE LOWER(marketplace) = LOWER(?) AND LOWER(asin_or_sku) = LOWER(?) LIMIT 1'
    )
    .get(marketplace, asinOrSku) as unknown as RawProductRow | undefined;

  if (!existing) {
    const insertResult = db
      .prepare(
        `INSERT INTO products (
          asin_or_sku, title, brand, category, image_url, marketplace,
          current_price, mrp, delivery_eta, in_stock, product_url, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        asinOrSku,
        title,
        brand,
        category,
        imageUrl,
        marketplace,
        priceNum,
        mrpNum,
        deliveryEta,
        inStock ? 1 : 0,
        productUrl,
        capturedAt
      );

    const productId = Number(insertResult.lastInsertRowid);
    db.prepare(
      'INSERT INTO price_snapshots (product_id, marketplace, price, captured_at) VALUES (?, ?, ?, ?)'
    ).run(productId, marketplace, priceNum, capturedAt);

    const row = db
      .prepare('SELECT * FROM products WHERE id = ?')
      .get(productId) as unknown as RawProductRow;
    const csvMirror = options.skipCsvMirror ? undefined : writeCsvMirror(db);

    console.log(
      `[DAAM API] Saved "${formatLogTitle(title)}" (₹${formatLogPrice(priceNum)}) -> ${formatCsvLogSuffix(csvMirror)}`
    );

    return {
      status: 201,
      body: {
        success: true,
        action: 'INSERTED_NEW',
        productId: asinOrSku,
        snapshotAppended: true,
        product: toProductRow(row),
        csvMirror,
      },
    };
  }

  const priceChanged = existing.current_price !== priceNum;
  const mrpChanged = (existing.mrp ?? null) !== (mrpNum ?? existing.mrp ?? null);
  const metadataChanged =
    existing.title !== title ||
    (brand !== null && existing.brand !== brand) ||
    (imageUrl !== null && existing.image_url !== imageUrl) ||
    (deliveryEta !== null && existing.delivery_eta !== deliveryEta) ||
    (productUrl !== null && existing.product_url !== productUrl) ||
    Boolean(existing.in_stock) !== inStock;

  db.prepare(
    `UPDATE products
     SET title = ?,
         brand = COALESCE(?, brand),
         category = COALESCE(?, category),
         image_url = COALESCE(?, image_url),
         current_price = ?,
         mrp = COALESCE(?, mrp),
         delivery_eta = COALESCE(?, delivery_eta),
         in_stock = ?,
         product_url = COALESCE(?, product_url),
         updated_at = ?
     WHERE id = ?`
  ).run(
    title,
    brand,
    category || existing.category,
    imageUrl,
    priceNum,
    mrpNum,
    deliveryEta,
    inStock ? 1 : 0,
    productUrl,
    capturedAt,
    existing.id
  );

  let snapshotAppended = false;
  if (priceChanged || mrpChanged) {
    db.prepare(
      'INSERT INTO price_snapshots (product_id, marketplace, price, captured_at) VALUES (?, ?, ?, ?)'
    ).run(existing.id, existing.marketplace, priceNum, capturedAt);
    snapshotAppended = true;
  }

  const updated = db
    .prepare('SELECT * FROM products WHERE id = ?')
    .get(existing.id) as unknown as RawProductRow;

  const action: IngestResult['action'] = snapshotAppended
    ? 'INSERTED_PRICE_CHANGE'
    : metadataChanged
      ? 'UPDATED_METADATA'
      : 'SKIPPED_DEDUPLICATED';

  const shouldFlushCsv =
    !options.skipCsvMirror &&
    (priceChanged || mrpChanged || metadataChanged || !fs.existsSync(resolveCsvPath()));
  const csvMirror = shouldFlushCsv ? writeCsvMirror(db) : undefined;

  if (action === 'SKIPPED_DEDUPLICATED') {
    const totalRows = Number(
      (db.prepare('SELECT COUNT(*) AS count FROM products').get() as { count: number }).count
    );
    console.log(
      `[DAAM API] Deduplicated "${formatLogTitle(title)}" (₹${formatLogPrice(priceNum)}) — unchanged (${totalRows} total rows)`
    );
  } else {
    console.log(
      `[DAAM API] Saved "${formatLogTitle(title)}" (₹${formatLogPrice(priceNum)}) -> ${formatCsvLogSuffix(csvMirror)}`
    );
  }

  return {
    status: 200,
    body: {
      success: true,
      action,
      productId: existing.asin_or_sku,
      snapshotAppended,
      product: toProductRow(updated),
      csvMirror,
    },
  };
}

export function getSettings(): SettingsRecord {
  const db = getDb();
  const row = db
    .prepare('SELECT id, theme, enabled_stores_json, active_pincode FROM user_settings WHERE id = 1')
    .get() as unknown as
    | { id: number; theme: string; enabled_stores_json: string; active_pincode: string }
    | undefined;

  if (!row) {
    const json = JSON.stringify(DEFAULT_ENABLED_STORES);
    return {
      id: 1,
      theme: 'light',
      enabled_stores_json: json,
      enabled_stores: [...DEFAULT_ENABLED_STORES],
      active_pincode: DEFAULT_ACTIVE_PINCODE,
    };
  }

  let parsedStores: string[] = [...DEFAULT_ENABLED_STORES];
  try {
    const parsed: unknown = JSON.parse(row.enabled_stores_json);
    if (Array.isArray(parsed)) {
      parsedStores = parsed.map((v) => String(v));
    }
  } catch {
    parsedStores = [...DEFAULT_ENABLED_STORES];
  }

  return {
    id: row.id,
    theme: row.theme === 'dark' ? 'dark' : 'light',
    enabled_stores_json: JSON.stringify(parsedStores),
    enabled_stores: parsedStores,
    active_pincode: row.active_pincode || DEFAULT_ACTIVE_PINCODE,
  };
}

export function updateSettings(
  rawBody: unknown
): { status: number; body: SettingsRecord | { error: string } } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { status: 400, body: { error: 'Request body must be a JSON object.' } };
  }

  const current = getSettings();
  const raw = rawBody as Record<string, unknown>;

  let nextTheme: 'light' | 'dark' = current.theme;
  if (raw.theme !== undefined) {
    if (raw.theme !== 'light' && raw.theme !== 'dark') {
      return { status: 422, body: { error: 'theme must be "light" or "dark".' } };
    }
    nextTheme = raw.theme;
  }

  let nextStoresJson = current.enabled_stores_json;
  if (raw.enabled_stores_json !== undefined) {
    if (typeof raw.enabled_stores_json === 'string') {
      try {
        const parsed: unknown = JSON.parse(raw.enabled_stores_json);
        if (!Array.isArray(parsed)) {
          return { status: 422, body: { error: 'enabled_stores_json must encode a JSON array.' } };
        }
        nextStoresJson = JSON.stringify(parsed.map((v) => String(v)));
      } catch {
        return { status: 422, body: { error: 'enabled_stores_json must be valid JSON.' } };
      }
    } else if (Array.isArray(raw.enabled_stores_json)) {
      nextStoresJson = JSON.stringify(raw.enabled_stores_json.map((v) => String(v)));
    } else {
      return { status: 422, body: { error: 'enabled_stores_json must be a JSON array or string.' } };
    }
  } else if (raw.enabled_stores !== undefined) {
    if (!Array.isArray(raw.enabled_stores)) {
      return { status: 422, body: { error: 'enabled_stores must be an array of store names.' } };
    }
    nextStoresJson = JSON.stringify(raw.enabled_stores.map((v) => String(v)));
  }

  let nextPincode = current.active_pincode;
  if (raw.active_pincode !== undefined) {
    const cleaned = String(raw.active_pincode).trim();
    if (!/^\d{6}$/.test(cleaned)) {
      return { status: 422, body: { error: 'active_pincode must be a 6-digit Indian PIN code.' } };
    }
    nextPincode = cleaned;
  }

  const db = getDb();
  db.prepare(
    'UPDATE user_settings SET theme = ?, enabled_stores_json = ?, active_pincode = ? WHERE id = 1'
  ).run(nextTheme, nextStoresJson, nextPincode);

  return { status: 200, body: getSettings() };
}

/**
 * Compatibility formatter for WXT extension `/api/v1/product/[platform]/[id]` calls.
 */
export function getProductIntelligenceCompat(platform: string, productId: string) {
  const detail = getProductDetail(productId);
  if (!detail) return null;

  const marketplace = normalizeMarketplaceName(platform);
  const exactOffer =
    detail.comparisons.find(
      (c) =>
        c.asin_or_sku.toLowerCase() === productId.toLowerCase() &&
        c.marketplace.toLowerCase() === marketplace.toLowerCase()
    ) ??
    detail.comparisons.find((c) => c.asin_or_sku.toLowerCase() === productId.toLowerCase()) ??
    detail.product;

  const series =
    detail.priceHistory.byMarketplace[exactOffer.marketplace] ??
    detail.priceHistory.byMarketplace[marketplace] ??
    [];
  const prices = series.length > 0 ? series.map((p) => p.price) : [exactOffer.current_price];
  const sorted = [...prices].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const medianPrice =
    sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
  const minPrice = sorted[0];
  const maxPrice = sorted[sorted.length - 1];
  const currentPrice = exactOffer.current_price;

  let code:
    | 'tracking_started'
    | 'lowest_seen'
    | 'highest_seen'
    | 'steady'
    | 'true_deal'
    | 'fair_price'
    | 'inflated' = 'fair_price';
  let label = 'Fair Price';
  let tone: 'neutral' | 'positive' | 'warning' | 'negative' = 'neutral';

  if (prices.length < 2) {
    code = 'tracking_started';
    label = 'First Explorer';
    tone = 'neutral';
  } else if (currentPrice <= minPrice) {
    code = 'lowest_seen';
    label = 'Lowest Seen';
    tone = 'positive';
  } else if (currentPrice < medianPrice * 0.95) {
    code = 'true_deal';
    label = 'True Deal';
    tone = 'positive';
  } else if (currentPrice >= maxPrice && maxPrice > minPrice) {
    code = 'highest_seen';
    label = 'Highest Seen';
    tone = 'negative';
  } else if (currentPrice > medianPrice * 1.06) {
    code = 'inflated';
    label = 'Above Typical Price';
    tone = 'warning';
  } else if (minPrice === maxPrice) {
    code = 'steady';
    label = 'Steady Price';
    tone = 'neutral';
  }

  return {
    brand: exactOffer.brand,
    imageUrl: exactOffer.image_url,
    sellerName: exactOffer.marketplace,
    categoryPath: [exactOffer.category],
    verdict: { code, label, tone },
    stats: {
      currentPrice,
      minPrice,
      maxPrice,
      medianPrice,
      dataPoints: prices.length,
    },
    history: series.map((pt) => ({
      timestamp: pt.captured_at,
      effectivePrice: pt.price,
      ...(exactOffer.mrp ? { mrp: exactOffer.mrp } : {}),
    })),
  };
}
