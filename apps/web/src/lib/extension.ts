/**
 * Daam Chrome Extension Detection & Route Gate
 *
 * Integration contract for the WXT extension teammate (`apps/extension` on `origin/Dev/website`):
 * 1. Set `document.documentElement.dataset.daamExtension = 'installed'` in the content script
 *    (at `document_start`) for Daam web app origins.
 * 2. Listen for `window.postMessage({ type: 'DAAM_EXTENSION_PING', source: 'daam-web' }, origin)`
 *    and reply with:
 *    `window.postMessage({ type: 'DAAM_EXTENSION_PONG', source: 'daam-extension', version: '0.1.0' }, origin)`.
 *
 * Dev-only override: set `NEXT_PUBLIC_BYPASS_EXTENSION_GATE=true` in `frontend/.env.local`
 * to unlock main shopping routes without installing the extension.
 */

export const EXTENSION_PING_TYPE = 'DAAM_EXTENSION_PING';
export const EXTENSION_PONG_TYPE = 'DAAM_EXTENSION_PONG';

export interface ExtensionHandshakeResult {
  installed: boolean;
  method: 'bypass_env' | 'dom_attribute' | 'post_message' | 'none';
  version?: string;
}

const EXACT_PUBLIC_ROUTES = new Set<string>([
  '/welcome',
  '/feedback',
  '/about',
  '/data',
  '/privacy',
  '/terms',
]);

/**
 * Dev-only override controlled solely by `NEXT_PUBLIC_BYPASS_EXTENSION_GATE=true`.
 */
export function isExtensionGateBypassed(): boolean {
  return process.env.NEXT_PUBLIC_BYPASS_EXTENSION_GATE === 'true';
}

const GATED_APP_ROUTES = new Set<string>(['/search', '/results', '/cart', '/profile']);

/**
 * Returns true strictly for the main shopping app routes gated behind the Daam extension.
 */
export function isGatedRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const normalized = pathname !== '/' ? pathname.replace(/\/+$/, '') : '/';
  return GATED_APP_ROUTES.has(normalized);
}

/**
 * Returns true for routes that MUST stay accessible without the Daam extension installed.
 */
export function isPublicRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const normalized = pathname !== '/' ? pathname.replace(/\/+$/, '') : '/';
  if (EXACT_PUBLIC_ROUTES.has(normalized)) return true;
  if (normalized.startsWith('/product/')) return true;
  if (normalized.startsWith('/u/')) return true;
  return false;
}

/**
 * Returns true for standalone mobile-adaptive share routes that omit the desktop header/footer.
 */
export function isStandaloneShareRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname.startsWith('/product/') || pathname.startsWith('/u/');
}

/**
 * Synchronous check for the WXT content script DOM marker.
 */
export function hasExtensionDomAttribute(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.daamExtension === 'installed';
}

/**
 * Real extension detection using DOM dataset check first, then a `window.postMessage`
 * PING/PONG handshake with the WXT content script.
 */
export function detectDaamExtension(timeoutMs = 350): Promise<ExtensionHandshakeResult> {
  if (typeof window === 'undefined') {
    return Promise.resolve({ installed: false, method: 'none' });
  }

  if (hasExtensionDomAttribute()) {
    return Promise.resolve({ installed: true, method: 'dom_attribute' });
  }

  return new Promise<ExtensionHandshakeResult>((resolve) => {
    let settled = false;

    const finish = (result: ExtensionHandshakeResult) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMessage);
      clearTimeout(timer);
      resolve(result);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const data = event.data as Record<string, unknown> | null;
      if (data && data.type === EXTENSION_PONG_TYPE) {
        finish({
          installed: true,
          method: 'post_message',
          version: typeof data.version === 'string' ? data.version : undefined,
        });
      }
    };

    const timer = setTimeout(() => {
      // Re-check DOM attribute in case the content script injected asynchronously during the handshake window.
      if (hasExtensionDomAttribute()) {
        finish({ installed: true, method: 'dom_attribute' });
      } else {
        finish({ installed: false, method: 'none' });
      }
    }, timeoutMs);

    window.addEventListener('message', onMessage);
    try {
      window.postMessage(
        { type: EXTENSION_PING_TYPE, source: 'daam-web' },
        window.location.origin,
      );
    } catch {
      finish({ installed: false, method: 'none' });
    }
  });
}
