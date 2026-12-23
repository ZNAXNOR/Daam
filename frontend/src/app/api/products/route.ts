import { listProducts } from '@/lib/server/catalogService';
import { corsJson, corsOptions } from '@/lib/server/cors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function OPTIONS(request: Request) {
  return corsOptions(request);
}

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const products = listProducts({
    q: searchParams.get('q'),
    category: searchParams.get('category'),
    asin: searchParams.get('asin'),
    marketplace: searchParams.get('marketplace'),
  });

  return corsJson(request, {
    count: products.length,
    products,
  });
}
