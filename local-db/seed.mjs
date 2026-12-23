/**
 * Zero-config seed script for the local Daam trial SQLite DB and CSV mirror.
 * Run with: node local-db/seed.mjs
 * Pass --reset to drop and recreate seeded rows and snapshots.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const localDbDir = path.resolve(process.env.DAAM_LOCAL_DB_DIR ?? scriptDir);
const dbPath = path.resolve(
  process.env.DAAM_SQLITE_PATH ??
    process.env.DAAM_LOCAL_DB_PATH ??
    path.join(localDbDir, 'daam-trial.db')
);
const csvPath = path.resolve(
  process.env.DAAM_CSV_PATH ??
    process.env.DAAM_LOCAL_CSV_PATH ??
    path.join(localDbDir, 'daam-live-data.csv')
);
const resetMode = process.argv.includes('--reset');

const DEFAULT_ENABLED_STORES = [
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
];

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asin_or_sku TEXT NOT NULL,
  title TEXT NOT NULL,
  brand TEXT,
  category TEXT NOT NULL,
  image_url TEXT,
  marketplace TEXT NOT NULL,
  current_price REAL NOT NULL,
  mrp REAL,
  delivery_eta TEXT,
  in_stock INTEGER NOT NULL DEFAULT 1,
  product_url TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE(marketplace, asin_or_sku)
);

CREATE TABLE IF NOT EXISTS price_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  marketplace TEXT NOT NULL,
  price REAL NOT NULL,
  captured_at TEXT NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  theme TEXT NOT NULL DEFAULT 'light',
  enabled_stores_json TEXT NOT NULL,
  active_pincode TEXT NOT NULL DEFAULT '400710'
);

CREATE INDEX IF NOT EXISTS idx_products_asin ON products(asin_or_sku);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_marketplace ON products(marketplace);
CREATE INDEX IF NOT EXISTS idx_snapshots_product_captured ON price_snapshots(product_id, captured_at);
`;

const SEED_PRODUCTS = [
  // Apple iPhone 16 128GB Black (Amazon ASIN B0DGJHBX5Y + multi-store comparisons)
  {
    asin_or_sku: 'B0DGJHBX5Y',
    title: 'Apple iPhone 16 128GB Black',
    brand: 'Apple',
    category: 'E-commerce',
    image_url: 'https://m.media-amazon.com/images/I/61135j8fPJL._SL1500_.jpg',
    marketplace: 'Amazon',
    current_price: 69900,
    mrp: 79900,
    delivery_eta: 'Tomorrow',
    in_stock: 1,
    product_url: 'https://www.amazon.in/dp/B0DGJHBX5Y',
    volatility: 0.08,
  },
  {
    asin_or_sku: 'MOBH4DQFG8NKX6HP',
    title: 'Apple iPhone 16 128GB Black',
    brand: 'Apple',
    category: 'E-commerce',
    image_url: 'https://m.media-amazon.com/images/I/61135j8fPJL._SL1500_.jpg',
    marketplace: 'Flipkart',
    current_price: 70499,
    mrp: 79900,
    delivery_eta: '2 days',
    in_stock: 1,
    product_url: 'https://www.flipkart.com/apple-iphone-16-black-128-gb/p/itm-b0dgjhbx5y',
    volatility: 0.09,
  },
  {
    asin_or_sku: 'CR-IPH16-128-BLK',
    title: 'Apple iPhone 16 128GB Black',
    brand: 'Apple',
    category: 'E-commerce',
    image_url: 'https://m.media-amazon.com/images/I/61135j8fPJL._SL1500_.jpg',
    marketplace: 'Croma',
    current_price: 71900,
    mrp: 79900,
    delivery_eta: 'Same day',
    in_stock: 1,
    product_url: 'https://www.croma.com/apple-iphone-16-128gb-black/p/309695',
    volatility: 0.06,
  },
  {
    asin_or_sku: 'RD-IPH16-128-BLK',
    title: 'Apple iPhone 16 128GB Black',
    brand: 'Apple',
    category: 'E-commerce',
    image_url: 'https://m.media-amazon.com/images/I/61135j8fPJL._SL1500_.jpg',
    marketplace: 'Reliance Digital',
    current_price: 72490,
    mrp: 79900,
    delivery_eta: '3 days',
    in_stock: 1,
    product_url: 'https://www.reliancedigital.in/apple-iphone-16-128gb-black/p/494423015',
    volatility: 0.07,
  },

  // Samsung Galaxy S24 FE 128GB Graphite
  {
    asin_or_sku: 'B0DH34S24F',
    title: 'Samsung Galaxy S24 FE 128GB Graphite',
    brand: 'Samsung',
    category: 'E-commerce',
    image_url: null,
    marketplace: 'Amazon',
    current_price: 34999,
    mrp: 59999,
    delivery_eta: 'Tomorrow',
    in_stock: 1,
    product_url: 'https://www.amazon.in/dp/B0DH34S24F',
    volatility: 0.14,
  },
  {
    asin_or_sku: 'FK-S24FE-128-GR',
    title: 'Samsung Galaxy S24 FE 128GB Graphite',
    brand: 'Samsung',
    category: 'E-commerce',
    image_url: null,
    marketplace: 'Flipkart',
    current_price: 35499,
    mrp: 59999,
    delivery_eta: '2 days',
    in_stock: 1,
    product_url: 'https://www.flipkart.com/samsung-galaxy-s24-fe-5g-graphite-128-gb/p/itm-s24fe',
    volatility: 0.15,
  },
  {
    asin_or_sku: 'CR-S24FE-128-GR',
    title: 'Samsung Galaxy S24 FE 128GB Graphite',
    brand: 'Samsung',
    category: 'E-commerce',
    image_url: null,
    marketplace: 'Croma',
    current_price: 35990,
    mrp: 59999,
    delivery_eta: '2 days',
    in_stock: 1,
    product_url: 'https://www.croma.com/samsung-galaxy-s24-fe-128gb-graphite/p/310212',
    volatility: 0.11,
  },
  {
    asin_or_sku: 'RD-S24FE-128-GR',
    title: 'Samsung Galaxy S24 FE 128GB Graphite',
    brand: 'Samsung',
    category: 'E-commerce',
    image_url: null,
    marketplace: 'Reliance Digital',
    current_price: 36499,
    mrp: 59999,
    delivery_eta: '3 days',
    in_stock: 0,
    product_url: 'https://www.reliancedigital.in/samsung-galaxy-s24-fe-128gb-graphite/p/494423900',
    volatility: 0.1,
  },

  // Aashirvaad Atta 5kg (Zepto, Blinkit, Instamart, BigBasket, Amazon)
  {
    asin_or_sku: 'ZP-AASH-ATTA-5KG',
    title: 'Aashirvaad Shudh Chakki Atta 5kg',
    brand: 'Aashirvaad',
    category: 'Quick Commerce',
    image_url: null,
    marketplace: 'Zepto',
    current_price: 275,
    mrp: 325,
    delivery_eta: '10 mins',
    in_stock: 1,
    product_url: 'https://www.zeptonow.com/pn/aashirvaad-shudh-chakki-atta-5kg/pvid/zp-aash-5kg',
    volatility: 0.09,
  },
  {
    asin_or_sku: 'BL-AASH-ATTA-5KG',
    title: 'Aashirvaad Shudh Chakki Atta 5kg',
    brand: 'Aashirvaad',
    category: 'Quick Commerce',
    image_url: null,
    marketplace: 'Blinkit',
    current_price: 279,
    mrp: 325,
    delivery_eta: '12 mins',
    in_stock: 1,
    product_url: 'https://blinkit.com/prn/aashirvaad-shudh-chakki-atta/prid/19512',
    volatility: 0.08,
  },
  {
    asin_or_sku: 'IM-AASH-ATTA-5KG',
    title: 'Aashirvaad Shudh Chakki Atta 5kg',
    brand: 'Aashirvaad',
    category: 'Quick Commerce',
    image_url: null,
    marketplace: 'Swiggy Instamart',
    current_price: 279,
    mrp: 325,
    delivery_eta: '15 mins',
    in_stock: 1,
    product_url: 'https://www.swiggy.com/instamart/item/aashirvaad-atta-5kg',
    volatility: 0.1,
  },
  {
    asin_or_sku: 'BB-AASH-ATTA-5KG',
    title: 'Aashirvaad Shudh Chakki Atta 5kg',
    brand: 'Aashirvaad',
    category: 'Quick Commerce',
    image_url: null,
    marketplace: 'BigBasket',
    current_price: 265,
    mrp: 325,
    delivery_eta: 'Tomorrow',
    in_stock: 1,
    product_url: 'https://www.bigbasket.com/pd/126903/aashirvaad-atta-whole-wheat-5-kg/',
    volatility: 0.07,
  },
  {
    asin_or_sku: 'B078W2S82N',
    title: 'Aashirvaad Shudh Chakki Atta 5kg',
    brand: 'Aashirvaad',
    category: 'Quick Commerce',
    image_url: null,
    marketplace: 'Amazon',
    current_price: 269,
    mrp: 325,
    delivery_eta: 'Tomorrow',
    in_stock: 1,
    product_url: 'https://www.amazon.in/dp/B078W2S82N',
    volatility: 0.08,
  },

  // Dolo 650 (Tata 1mg, PharmEasy, Truemeds, Netmeds)
  {
    asin_or_sku: '1MG-DOLO-650-15',
    title: 'Dolo 650 Tablet (15 Tablets)',
    brand: 'Micro Labs',
    category: 'Pharma',
    image_url: null,
    marketplace: 'Tata 1mg',
    current_price: 30,
    mrp: 34,
    delivery_eta: 'Same day',
    in_stock: 1,
    product_url: 'https://www.1mg.com/drugs/dolo-650-tablet-74467',
    volatility: 0.06,
  },
  {
    asin_or_sku: 'PE-DOLO-650-15',
    title: 'Dolo 650 Tablet (15 Tablets)',
    brand: 'Micro Labs',
    category: 'Pharma',
    image_url: null,
    marketplace: 'PharmEasy',
    current_price: 29,
    mrp: 34,
    delivery_eta: 'Tomorrow',
    in_stock: 1,
    product_url: 'https://pharmeasy.in/online-medicine-order/dolo-650mg-strip-of-15-tablets-44140',
    volatility: 0.07,
  },
  {
    asin_or_sku: 'TM-DOLO-650-15',
    title: 'Dolo 650 Tablet (15 Tablets)',
    brand: 'Micro Labs',
    category: 'Pharma',
    image_url: null,
    marketplace: 'Truemeds',
    current_price: 28,
    mrp: 34,
    delivery_eta: '2 days',
    in_stock: 1,
    product_url: 'https://www.truemeds.in/medicine/dolo-650-tablet-tm-dolo650',
    volatility: 0.08,
  },
  {
    asin_or_sku: 'NM-DOLO-650-15',
    title: 'Dolo 650 Tablet (15 Tablets)',
    brand: 'Micro Labs',
    category: 'Pharma',
    image_url: null,
    marketplace: 'Netmeds',
    current_price: 31,
    mrp: 34,
    delivery_eta: '2 days',
    in_stock: 1,
    product_url: 'https://www.netmeds.com/prescriptions/dolo-650mg-tablet-15-s',
    volatility: 0.05,
  },

  // CBC Blood Test (Tata 1mg, PharmEasy, OrangeLabs)
  {
    asin_or_sku: '1MG-LAB-CBC',
    title: 'Complete Blood Count (CBC) Blood Test',
    brand: 'Diagnostics',
    category: 'Lab Tests',
    image_url: null,
    marketplace: 'Tata 1mg',
    current_price: 349,
    mrp: 500,
    delivery_eta: 'Tomorrow, 7 AM',
    in_stock: 1,
    product_url: 'https://www.1mg.com/labs/test/complete-blood-count-cbc-1522',
    volatility: 0.12,
  },
  {
    asin_or_sku: 'PE-LAB-CBC',
    title: 'Complete Blood Count (CBC) Blood Test',
    brand: 'Diagnostics',
    category: 'Lab Tests',
    image_url: null,
    marketplace: 'PharmEasy',
    current_price: 329,
    mrp: 499,
    delivery_eta: 'Tomorrow, 8 AM',
    in_stock: 1,
    product_url: 'https://pharmeasy.in/diagnostics/tests/complete-blood-count-cbc-3',
    volatility: 0.13,
  },
  {
    asin_or_sku: 'OL-LAB-CBC',
    title: 'Complete Blood Count (CBC) Blood Test',
    brand: 'Diagnostics',
    category: 'Lab Tests',
    image_url: null,
    marketplace: 'OrangeLabs',
    current_price: 299,
    mrp: 450,
    delivery_eta: 'Tomorrow, 6:30 AM',
    in_stock: 1,
    product_url: 'https://www.orangehealth.in/lab-tests/cbc-test',
    volatility: 0.11,
  },
];

// Days ago offsets spanning 1Y, 6M, 3M, and 1M cleanly.
const SNAPSHOT_OFFSETS_DAYS = [
  355, 320, 285, 250, 215,
  175, 150, 125, 100,
  85, 68, 52, 38,
  26, 18, 11, 5, 0,
];

function deterministicWave(seedStr, stepIdx, volatility) {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const angle = (stepIdx * 1.15 + (hash % 17) * 0.37);
  // Blend periodic wave with festive dip around ~68 days ago and ~250 days ago.
  const baseWave = Math.sin(angle) * volatility * 0.65;
  const festiveDip = stepIdx === 3 || stepIdx === 10 ? -volatility * 0.55 : 0;
  return baseWave + festiveDip;
}

function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function writeCsvMirror(db) {
  const oneYearAgoIso = new Date(Date.now() - 365 * 86_400_000).toISOString();
  const rows = db
    .prepare(
      `SELECT
        p.id,
        p.asin_or_sku,
        p.title,
        p.brand,
        p.category,
        p.marketplace,
        p.current_price,
        p.mrp,
        p.delivery_eta,
        p.in_stock,
        p.product_url,
        p.image_url,
        p.updated_at,
        COUNT(s.id) AS snapshot_count,
        ROUND(MIN(CASE WHEN s.captured_at >= ? THEN s.price END), 2) AS min_price_1y,
        ROUND(MAX(CASE WHEN s.captured_at >= ? THEN s.price END), 2) AS max_price_1y,
        ROUND(AVG(CASE WHEN s.captured_at >= ? THEN s.price END), 2) AS avg_price_1y
      FROM products p
      LEFT JOIN price_snapshots s ON s.product_id = p.id
      GROUP BY p.id
      ORDER BY p.category ASC, p.title ASC, p.current_price ASC`
    )
    .all(oneYearAgoIso, oneYearAgoIso, oneYearAgoIso);

  const headers = [
    'id',
    'asin_or_sku',
    'title',
    'brand',
    'category',
    'marketplace',
    'current_price',
    'mrp',
    'delivery_eta',
    'in_stock',
    'product_url',
    'image_url',
    'updated_at',
    'snapshot_count',
    'min_price_1y',
    'max_price_1y',
    'avg_price_1y',
  ];

  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(
      [
        row.id,
        row.asin_or_sku,
        row.title,
        row.brand,
        row.category,
        row.marketplace,
        row.current_price,
        row.mrp,
        row.delivery_eta,
        row.in_stock ? 'true' : 'false',
        row.product_url,
        row.image_url,
        row.updated_at,
        row.snapshot_count,
        row.min_price_1y,
        row.max_price_1y,
        row.avg_price_1y,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const content = `${lines.join('\r\n')}\r\n`;
  const tmpPath = path.join(
    path.dirname(csvPath),
    `${path.basename(csvPath)}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`
  );
  fs.writeFileSync(tmpPath, content, 'utf8');
  try {
    fs.renameSync(tmpPath, csvPath);
  } catch (error) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup error.
    }
    throw error;
  }
  return rows.length;
}

fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');
db.exec(SCHEMA_SQL);

if (resetMode) {
  db.exec('DELETE FROM price_snapshots; DELETE FROM products; DELETE FROM user_settings;');
}

db.prepare(
  `INSERT OR IGNORE INTO user_settings (id, theme, enabled_stores_json, active_pincode)
   VALUES (1, 'light', ?, '400710')`
).run(JSON.stringify(DEFAULT_ENABLED_STORES));

const upsertProductStmt = db.prepare(`
  INSERT INTO products (
    asin_or_sku, title, brand, category, image_url, marketplace,
    current_price, mrp, delivery_eta, in_stock, product_url, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(marketplace, asin_or_sku) DO UPDATE SET
    title = excluded.title,
    brand = excluded.brand,
    category = excluded.category,
    image_url = COALESCE(excluded.image_url, products.image_url),
    current_price = excluded.current_price,
    mrp = excluded.mrp,
    delivery_eta = excluded.delivery_eta,
    in_stock = excluded.in_stock,
    product_url = excluded.product_url,
    updated_at = excluded.updated_at
  RETURNING id
`);

const countSnapshotsStmt = db.prepare(
  'SELECT COUNT(*) AS count FROM price_snapshots WHERE product_id = ?'
);
const insertSnapshotStmt = db.prepare(
  'INSERT INTO price_snapshots (product_id, marketplace, price, captured_at) VALUES (?, ?, ?, ?)'
);

const nowMs = Date.now();
const nowIso = new Date(nowMs).toISOString();
let insertedSnapshots = 0;

db.exec('BEGIN');
try {
  for (const item of SEED_PRODUCTS) {
    const row = upsertProductStmt.get(
      item.asin_or_sku,
      item.title,
      item.brand,
      item.category,
      item.image_url,
      item.marketplace,
      item.current_price,
      item.mrp,
      item.delivery_eta,
      item.in_stock,
      item.product_url,
      nowIso
    );
    const productId = Number(row.id);
    const existingCount = Number(countSnapshotsStmt.get(productId).count);

    if (existingCount === 0) {
      for (let i = 0; i < SNAPSHOT_OFFSETS_DAYS.length; i += 1) {
        const daysAgo = SNAPSHOT_OFFSETS_DAYS[i];
        const capturedAt = new Date(nowMs - daysAgo * 86_400_000).toISOString();
        let price = item.current_price;
        if (i < SNAPSHOT_OFFSETS_DAYS.length - 1) {
          const drift = deterministicWave(`${item.marketplace}:${item.asin_or_sku}`, i, item.volatility);
          const candidate = Math.round(item.current_price * (1 + drift));
          const minBound = Math.max(1, Math.round(item.current_price * 0.78));
          const maxBound = item.mrp ? item.mrp : Math.round(item.current_price * 1.15);
          price = Math.max(minBound, Math.min(maxBound, candidate));
        }
        insertSnapshotStmt.run(productId, item.marketplace, price, capturedAt);
        insertedSnapshots += 1;
      }
    }
  }
  db.exec('COMMIT');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
}

const csvRows = writeCsvMirror(db);
// Fold WAL pages into the main .db file so daam-trial.db is self-contained on disk.
db.exec('PRAGMA wal_checkpoint(TRUNCATE);');

const totals = {
  products: Number(db.prepare('SELECT COUNT(*) AS c FROM products').get().c),
  price_snapshots: Number(db.prepare('SELECT COUNT(*) AS c FROM price_snapshots').get().c),
  user_settings: Number(db.prepare('SELECT COUNT(*) AS c FROM user_settings').get().c),
};

db.close();

console.log(
  JSON.stringify(
    {
      seeded: true,
      dbPath,
      csvPath,
      insertedSnapshots,
      csvRows,
      totals,
    },
    null,
    2
  )
);
