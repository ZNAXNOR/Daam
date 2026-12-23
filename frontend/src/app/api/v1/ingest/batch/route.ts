import fs from 'node:fs';
import {
  formatCsvLogSuffix,
  getProductIntelligenceCompat,
  ingestProduct,
} from '@/lib/server/catalogService';
import { corsJson, corsOptions } from '@/lib/server/cors';
import { writeCsvMirror, type CsvMirrorResult } from '@/lib/server/csvMirror';
import { getDb, resolveCsvPath } from '@/lib/server/sqliteDb';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function OPTIONS(request: Request) {
  return corsOptions(request);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    console.warn('[DAAM API] Batch rejected — request body must be valid JSON.');
    return corsJson(request, { error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    console.warn('[DAAM API] Batch rejected — invalid batch payload.');
    return corsJson(request, { error: 'Invalid batch payload.' }, { status: 400 });
  }

  const { platform, items } = body as { platform?: unknown; items?: unknown };
  if (typeof platform !== 'string' || !Array.isArray(items)) {
    console.warn('[DAAM API] Batch rejected — platform (string) and items (array) are required.');
    return corsJson(
      request,
      { error: 'platform (string) and items (array) are required.' },
      { status: 422 }
    );
  }

  let ingestedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  let rejectedCount = 0;
  let anyChanged = false;
  const verdicts: Record<
    string,
    { code: string; tone: string; label: string; medianPrice: number | null }
  > = {};

  for (const item of items.slice(0, 60)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      skippedCount += 1;
      rejectedCount += 1;
      console.warn('[DAAM API] Rejected batch item — entry is not an object.');
      continue;
    }
    const merged = { ...(item as Record<string, unknown>), platform };
    const result = ingestProduct(merged, { skipCsvMirror: true });
    if (result.body.success) {
      if (result.body.action === 'INSERTED_NEW' || result.body.action === 'INSERTED_PRICE_CHANGE') {
        ingestedCount += 1;
        anyChanged = true;
      } else if (result.body.action === 'UPDATED_METADATA') {
        updatedCount += 1;
        skippedCount += 1;
        anyChanged = true;
      } else {
        skippedCount += 1;
      }
      const intel = getProductIntelligenceCompat(platform, result.body.productId);
      if (intel) {
        verdicts[result.body.productId] = {
          code: intel.verdict.code,
          tone: intel.verdict.tone,
          label: intel.verdict.label,
          medianPrice: intel.stats.medianPrice,
        };
      }
    } else {
      skippedCount += 1;
      rejectedCount += 1;
    }
  }

  let csvMirror: CsvMirrorResult | undefined;
  if (anyChanged || !fs.existsSync(resolveCsvPath())) {
    csvMirror = writeCsvMirror(getDb());
  }

  console.log(
    `[DAAM API] Batch (${platform}): saved=${ingestedCount}, updated=${updatedCount}, unchanged=${Math.max(0, skippedCount - updatedCount - rejectedCount)}, rejected=${rejectedCount} -> ${
      csvMirror ? formatCsvLogSuffix(csvMirror) : 'CSV unchanged'
    }`
  );

  return corsJson(request, {
    ingestedCount,
    updatedCount,
    skippedCount,
    rejectedCount,
    verdicts,
    csvMirror,
  });
}
