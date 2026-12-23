import { getProductIntelligenceCompat } from '@/lib/server/catalogService';
import { corsJson, corsOptions } from '@/lib/server/cors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ platform: string; id: string }>;
}

export function OPTIONS(request: Request) {
  return corsOptions(request);
}

export async function GET(request: Request, context: RouteContext) {
  const { platform, id } = await context.params;
  const intel = getProductIntelligenceCompat(platform, id);
  if (!intel) {
    return corsJson(request, { error: 'Product not found.' }, { status: 404 });
  }
  return corsJson(request, intel);
}
