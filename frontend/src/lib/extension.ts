/**
 * Daam Chrome Extension Detection, Bridge Protocol & Route Gate
 *
 * Content-script bridge (`apps/extension/entrypoints/daam-bridge.content.ts`):
 * - Sets `data-daam-extension="installed"` on `document.documentElement` at `document_start`.
 * - Dispatches `daam:extension-ready` CustomEvent on `window`.
 * - Posts `{ source: 'daam-extension', type: 'DAAM_EXTENSION_STATE', installed: true, theme?, enabledStores? }`.
 * - Accepts `{ source: 'daam-webapp', type: 'DAAM_SYNC_SETTINGS', theme?, enabledStores? }` to update `chrome.storage.local`.
 *
 * Dev-only override: set `NEXT_PUBLIC_BYPASS_EXTENSION_GATE=true` in `frontend/.env.local`
 * to unlock main shopping routes without installing the extension.
 */

export const EXTENSION_PING_TYPE = 'DAAM_EXTENSION_PING';
export const EXTENSION_PONG_TYPE = 'DAAM_EXTENSION_PONG';
export const EXTENSION_STATE_TYPE = 'DAAM_EXTENSION_STATE';
export const WEBAPP_SYNC_SETTINGS_TYPE = 'DAAM_SYNC_SETTINGS';
export const EXTENSION_MESSAGE_SOURCE = 'daam-extension';
export const WEBAPP_MESSAGE_SOURCE = 'daam-webapp';
export const EXTENSION_READY_EVENT = 'daam:extension-ready';

export interface ExtensionStateMessage {
  source: typeof EXTENSION_MESSAGE_SOURCE;
  type: typeof EXTENSION_STATE_TYPE;
  installed: true;
  theme?: 'light' | 'dark';
  enabledStores?: string[];
}

export interface WebAppSyncSettingsMessage {
  source: typeof WEBAPP_MESSAGE_SOURCE;
  type: typeof WEBAPP_SYNC_SETTINGS_TYPE;
  theme?: 'light' | 'dark';
  enabledStores?: string[];
}

export interface ExtensionHandshakeResult {
  installed: boolean;
  method: 'bypass_env' | 'dom_attribute' | 'post_message' | 'ready_event' | 'none';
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

const GATED_APP_ROUTES = new Set<string>(['/', '/results', '/cart', '/profile']);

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
  return (
    document.documentElement.getAttribute('data-daam-extension') === 'installed' ||
    document.documentElement.dataset.daamExtension === 'installed'
  );
}

/**
 * Narrow and validate an incoming `DAAM_EXTENSION_STATE` window message.
 */
export function parseExtensionStateMessage(raw: unknown): ExtensionStateMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  if (
    data.source !== EXTENSION_MESSAGE_SOURCE ||
    data.type !== EXTENSION_STATE_TYPE ||
    data.installed !== true
  ) {
    return null;
  }

  const theme = data.theme === 'light' || data.theme === 'dark' ? data.theme : undefined;
  let enabledStores: string[] | undefined;
  if (Array.isArray(data.enabledStores)) {
    const cleaned = data.enabledStores
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean);
    enabledStores = [...new Set(cleaned)];
  }

  return {
    source: EXTENSION_MESSAGE_SOURCE,
    type: EXTENSION_STATE_TYPE,
    installed: true,
    ...(theme !== undefined ? { theme } : {}),
    ...(enabledStores !== undefined ? { enabledStores } : {}),
  };
}

/**
 * Ask the WXT bridge content script to post the latest `DAAM_EXTENSION_STATE` snapshot.
 */
export function requestExtensionState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.postMessage(
      { type: EXTENSION_PING_TYPE, source: WEBAPP_MESSAGE_SOURCE },
      window.location.origin,
    );
  } catch {
    // Ignore postMessage failures in restricted contexts.
  }
}

/**
 * Push updated theme and/or canonical enabled store IDs to the WXT bridge content script.
 */
export function postSettingsToExtension(payload: {
  theme?: 'light' | 'dark';
  enabledStores?: string[];
}): void {
  if (typeof window === 'undefined') return;
  if (payload.theme === undefined && payload.enabledStores === undefined) return;
  const message: WebAppSyncSettingsMessage = {
    source: WEBAPP_MESSAGE_SOURCE,
    type: WEBAPP_SYNC_SETTINGS_TYPE,
    ...(payload.theme !== undefined ? { theme: payload.theme } : {}),
    ...(payload.enabledStores !== undefined ? { enabledStores: payload.enabledStores } : {}),
  };
  try {
    window.postMessage(message, window.location.origin);
  } catch {
    // Ignore postMessage failures when no window origin is available.
  }
}

/**
 * Real extension detection using DOM attribute check first, then `daam:extension-ready`
 * or `window.postMessage` PING/PONG/`DAAM_EXTENSION_STATE` handshake.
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
      window.removeEventListener(EXTENSION_READY_EVENT, onReady);
      clearTimeout(timer);
      resolve(result);
    };

    const onReady = () => {
      finish({ installed: true, method: 'ready_event' });
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const stateMsg = parseExtensionStateMessage(event.data);
      if (stateMsg) {
        finish({ installed: true, method: 'post_message' });
        return;
      }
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
      if (hasExtensionDomAttribute()) {
        finish({ installed: true, method: 'dom_attribute' });
      } else {
        finish({ installed: false, method: 'none' });
      }
    }, timeoutMs);

    window.addEventListener('message', onMessage);
    window.addEventListener(EXTENSION_READY_EVENT, onReady);
    requestExtensionState();
  });
}
