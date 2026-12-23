import { getProductDetail } from '@/lib/server/catalogService';
import { corsJson, corsOptions } from '@/lib/server/cors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ asinOrId: string }>;
}

export function OPTIONS(request: Request) {
  return corsOptions(request);
}

export async function GET(request: Request, context: RouteContext) {
  const { asinOrId } = await context.params;
  const detail = getProductDetail(asinOrId);
  if (!detail) {
    return corsJson(request, { error: 'Product not found.', asinOrId }, { status: 404 });
  }
  return corsJson(request, detail);
}
