import { getHealth } from '@/lib/server/catalogService';
import { corsJson, corsOptions } from '@/lib/server/cors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function OPTIONS(request: Request) {
  return corsOptions(request);
}

export function GET(request: Request) {
  return corsJson(request, getHealth());
}
