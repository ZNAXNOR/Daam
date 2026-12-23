import { ingestProduct } from '@/lib/server/catalogService';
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
    return corsJson(
      request,
      { success: false, error: 'Request body must be valid JSON.' },
      { status: 400 }
    );
  }

  const result = ingestProduct(body);
  const compatAction =
    result.body.action === 'INSERTED_NEW' || result.body.action === 'INSERTED_PRICE_CHANGE'
      ? 'INSERTED_PRICE_CHANGE'
      : result.body.action === 'REJECTED_ANOMALY'
        ? 'REJECTED_ANOMALY'
        : 'SKIPPED_DEDUPLICATED';

  return corsJson(
    request,
    {
      ...result.body,
      action: compatAction,
    },
    { status: result.status }
  );
}
