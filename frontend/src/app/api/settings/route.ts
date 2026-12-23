import { getSettings, updateSettings } from '@/lib/server/catalogService';
import { corsJson, corsOptions } from '@/lib/server/cors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function OPTIONS(request: Request) {
  return corsOptions(request);
}

export function GET(request: Request) {
  return corsJson(request, getSettings());
}

async function handleSave(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return corsJson(request, { error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const result = updateSettings(body);
  return corsJson(request, result.body, { status: result.status });
}

export function PUT(request: Request) {
  return handleSave(request);
}

export function POST(request: Request) {
  return handleSave(request);
}
