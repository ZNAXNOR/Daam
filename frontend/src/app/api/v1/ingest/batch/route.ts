import { getProductIntelligenceCompat, ingestProduct } from '@/lib/server/catalogService';
import { corsJson, corsOptions } from '@/lib/server/cors';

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
    return corsJson(request, { error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return corsJson(request, { error: 'Invalid batch payload.' }, { status: 400 });
  }

  const { platform, items } = body as { platform?: unknown; items?: unknown };
  if (typeof platform !== 'string' || !Array.isArray(items)) {
    return corsJson(
      request,
      { error: 'platform (string) and items (array) are required.' },
      { status: 422 }
    );
  }

  let ingestedCount = 0;
  let skippedCount = 0;
  const verdicts: Record<string, { code: string; tone: string; label: string; medianPrice: number | null }> = {};

  for (const item of items.slice(0, 60)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      skippedCount += 1;
      continue;
    }
    const merged = { ...(item as Record<string, unknown>), platform };
    const result = ingestProduct(merged);
    if (result.body.success) {
      if (result.body.action === 'INSERTED_NEW' || result.body.action === 'INSERTED_PRICE_CHANGE') {
        ingestedCount += 1;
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
    }
  }

  return corsJson(request, { ingestedCount, skippedCount, verdicts });
}
