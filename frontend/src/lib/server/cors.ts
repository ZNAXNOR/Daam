import { NextResponse } from 'next/server';

const ALLOWED_EXACT_ORIGINS = new Set<string>([
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:3002',
  'http://127.0.0.1:3002',
]);

const ALLOWED_DOMAIN_SUFFIXES = [
  'amazon.in',
  'amazon.com',
  'amazon.co.uk',
  'amazon.de',
  'amazon.ca',
  'amazon.co.jp',
  'amazon.com.au',
  'flipkart.com',
  'blinkit.com',
  'zeptonow.com',
  'swiggy.com',
  'bigbasket.com',
  'croma.com',
  'reliancedigital.in',
  '1mg.com',
  'pharmeasy.in',
  'truemeds.in',
  'netmeds.com',
  'apollopharmacy.in',
  'apollo247.com',
  'orangehealth.in',
  'metropolisindia.com',
];

function isAllowedOrigin(origin: string): boolean {
  if (origin.startsWith('chrome-extension://') || origin.startsWith('moz-extension://')) {
    return true;
  }
  if (ALLOWED_EXACT_ORIGINS.has(origin)) {
    return true;
  }
  try {
    const parsed = new URL(origin);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_DOMAIN_SUFFIXES.some(
      (suffix) => parsed.hostname === suffix || parsed.hostname.endsWith(`.${suffix}`)
    );
  } catch {
    return false;
  }
}

export function buildCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, Accept, X-Daam-Install-Id, X-Daam-Batch-Id',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function corsJson(
  request: Request,
  body: unknown,
  init: ResponseInit = {}
): NextResponse {
  const merged = new Headers(init.headers);
  const cors = buildCorsHeaders(request);
  for (const [k, v] of Object.entries(cors)) {
    merged.set(k, v);
  }
  if (!merged.has('Cache-Control')) {
    merged.set('Cache-Control', 'no-store');
  }
  return NextResponse.json(body, { ...init, headers: merged });
}

export function corsOptions(request: Request): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: buildCorsHeaders(request),
  });
}
