import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { resolveCsvPath, resolveFallbackCsvPath } from './sqliteDb';

export interface CsvMirrorResult {
  ok: boolean;
  path: string;
  fallbackPath?: string;
  fallbackWritten?: boolean;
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

const LOCK_RETRY_DELAY_MS = 150;

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getErrorCode(error: unknown): string {
  if (!error || typeof error !== 'object' || !('code' in error)) return 'UNKNOWN';
  return String((error as { code?: unknown }).code);
}

function isWindowsLockError(error: unknown): boolean {
  const code = getErrorCode(error);
  return code === 'EBUSY' || code === 'EPERM' || code === 'EACCES';
}

function sleepSyncMs(ms: number): void {
  try {
    const buffer = new SharedArrayBuffer(4);
    const view = new Int32Array(buffer);
    Atomics.wait(view, 0, 0, ms);
  } catch {
    const deadline = Date.now() + ms;
    while (Date.now() < deadline) {
      // Short busy-wait fallback if SharedArrayBuffer is unavailable.
    }
  }
}

function unlinkSafe(filePath: string): void {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors for temp file.
  }
}

function atomicWriteFile(targetPath: string, content: string): void {
  const dir = path.dirname(targetPath);
  const tmpPath = path.join(
    dir,
    `${path.basename(targetPath)}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`
  );
  fs.writeFileSync(tmpPath, content, 'utf8');
  try {
    fs.renameSync(tmpPath, targetPath);
  } catch (error) {
    if (isWindowsLockError(error)) {
      // Brief single retry for transient Windows AV/indexer/Excel locks.
      sleepSyncMs(LOCK_RETRY_DELAY_MS);
      try {
        fs.renameSync(tmpPath, targetPath);
        return;
      } catch (retryError) {
        unlinkSafe(tmpPath);
        throw retryError;
      }
    }
    unlinkSafe(tmpPath);
    throw error;
  }
}

export function writeCsvMirror(db: DatabaseSync): CsvMirrorResult {
  const csvPath = resolveCsvPath();
  const fallbackPath = resolveFallbackCsvPath(csvPath);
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

  try {
    atomicWriteFile(csvPath, content);
    return { ok: true, path: csvPath, rowCount: rows.length };
  } catch (error) {
    const code = getErrorCode(error);
    if (isWindowsLockError(error)) {
      let fallbackWritten = false;
      try {
        atomicWriteFile(fallbackPath, content);
        fallbackWritten = true;
        console.warn(
          `[DAAM CSV WARNING] ${csvPath} is locked by another process (${code}) after retrying! Close Excel to resume live writes. Wrote full snapshot (${rows.length} rows) to fallback: ${fallbackPath}`
        );
      } catch (fallbackError) {
        const fbCode = getErrorCode(fallbackError);
        console.warn(
          `[DAAM CSV WARNING] ${csvPath} is locked (${code}) AND fallback ${fallbackPath} also failed (${fbCode}). SQLite write succeeded.`
        );
      }

      const warning = fallbackWritten
        ? `CSV mirror ${csvPath} is locked (${code}). Close Excel to resume updating it; wrote full snapshot to ${fallbackPath}.`
        : `CSV mirror ${csvPath} is locked (${code}) and fallback write to ${fallbackPath} failed. SQLite write succeeded.`;

      return {
        ok: false,
        path: csvPath,
        fallbackPath,
        fallbackWritten,
        rowCount: rows.length,
        warning,
      };
    }

    const message = error instanceof Error ? error.message : String(error);
    const warning = `CSV mirror failed (${message}); SQLite write succeeded.`;
    console.warn(`[DAAM CSV WARNING] ${warning}`);
    return { ok: false, path: csvPath, fallbackWritten: false, rowCount: rows.length, warning };
  }
}
