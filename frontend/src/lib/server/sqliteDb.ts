import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const DEFAULT_ENABLED_STORES: readonly string[] = [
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

export const DEFAULT_ACTIVE_PINCODE = '400710';

export function resolveLocalDbDir(): string {
  if (process.env.DAAM_LOCAL_DB_DIR) {
    return path.resolve(process.env.DAAM_LOCAL_DB_DIR);
  }
  const cwd = process.cwd();
  const siblingDir = path.resolve(cwd, '..', 'local-db');
  if (path.basename(cwd).toLowerCase() === 'frontend' || fs.existsSync(siblingDir)) {
    return siblingDir;
  }
  return path.resolve(cwd, 'local-db');
}

export function resolveDbPath(): string {
  if (process.env.DAAM_LOCAL_DB_PATH) {
    return path.resolve(process.env.DAAM_LOCAL_DB_PATH);
  }
  return path.join(resolveLocalDbDir(), 'daam-trial.db');
}

export function resolveCsvPath(): string {
  if (process.env.DAAM_LOCAL_CSV_PATH) {
    return path.resolve(process.env.DAAM_LOCAL_CSV_PATH);
  }
  return path.join(resolveLocalDbDir(), 'daam-live-data.csv');
}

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

declare global {
  // Reuse a single DatabaseSync instance across Next.js hot reloads.
  var __daamTrialDb: DatabaseSync | undefined;
  var __daamTrialDbPath: string | undefined;
}

export function getDb(): DatabaseSync {
  const dbPath = resolveDbPath();
  if (globalThis.__daamTrialDb && globalThis.__daamTrialDbPath === dbPath) {
    return globalThis.__daamTrialDb;
  }

  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA_SQL);

  db.prepare(
    `INSERT OR IGNORE INTO user_settings (id, theme, enabled_stores_json, active_pincode)
     VALUES (1, ?, ?, ?)`
  ).run('light', JSON.stringify(DEFAULT_ENABLED_STORES), DEFAULT_ACTIVE_PINCODE);

  globalThis.__daamTrialDb = db;
  globalThis.__daamTrialDbPath = dbPath;
  return db;
}
