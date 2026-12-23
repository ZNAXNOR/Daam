import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { resolveCsvPath } from './sqliteDb';

export interface CsvMirrorResult {
  ok: boolean;
  path: string;
  rowCount: number;
  warning?: string;
}

interface CsvQueryRow {
  id: number;
  asin_or_sku: string;
  title: string;
  brand: string | null;
  category: string;
  marketplace: string;
  current_price: number;
  mrp: number | null;
  delivery_eta: string | null;
  in_stock: number;
  product_url: string | null;
  image_url: string | null;
  updated_at: string;
  snapshot_count: number;
  min_price_1y: number | null;
  max_price_1y: number | null;
  avg_price_1y: number | null;
}

const CSV_HEADERS = [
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
] as const;

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function isWindowsLockError(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('code' in error)) return false;
  const code = String((error as { code?: unknown }).code);
  return code === 'EBUSY' || code === 'EPERM' || code === 'EACCES';
}

export function writeCsvMirror(db: DatabaseSync): CsvMirrorResult {
  const csvPath = resolveCsvPath();
  const dir = path.dirname(csvPath);
  fs.mkdirSync(dir, { recursive: true });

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
    .all(oneYearAgoIso, oneYearAgoIso, oneYearAgoIso) as unknown as CsvQueryRow[];

  const lines: string[] = [CSV_HEADERS.join(',')];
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
    dir,
    `${path.basename(csvPath)}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`
  );

  try {
    // Write to a sibling temp file first so readers never observe a half-written CSV.
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, csvPath);
    return { ok: true, path: csvPath, rowCount: rows.length };
  } catch (error) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Ignore cleanup errors for temp file.
    }

    if (isWindowsLockError(error)) {
      const code = (error as { code: string }).code;
      const warning = `CSV mirror skipped because ${csvPath} is locked (${code}). Close Excel or the viewer holding the file; SQLite write succeeded.`;
      console.warn(`[daam-csv-mirror] ${warning}`);
      return { ok: false, path: csvPath, rowCount: rows.length, warning };
    }

    const message = error instanceof Error ? error.message : String(error);
    const warning = `CSV mirror failed (${message}); SQLite write succeeded.`;
    console.warn(`[daam-csv-mirror] ${warning}`);
    return { ok: false, path: csvPath, rowCount: rows.length, warning };
  }
}
