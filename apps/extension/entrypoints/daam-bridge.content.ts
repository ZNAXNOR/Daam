const THEME_STORAGE_KEY = 'daam-theme';
const ENABLED_STORES_STORAGE_KEY = 'daam_enabled_stores';

const BRIDGE_SOURCE = 'daam-extension';
const WEBAPP_SOURCE = 'daam-webapp';
const LEGACY_WEBAPP_SOURCE = 'daam-web';

const MSG_EXTENSION_STATE = 'DAAM_EXTENSION_STATE';
const MSG_SYNC_SETTINGS = 'DAAM_SYNC_SETTINGS';
const MSG_EXTENSION_PING = 'DAAM_EXTENSION_PING';
const MSG_EXTENSION_PONG = 'DAAM_EXTENSION_PONG';
const READY_EVENT_NAME = 'daam:extension-ready';

type ThemeMode = 'light' | 'dark';

interface ExtensionStatePayload {
	source: typeof BRIDGE_SOURCE;
	type: typeof MSG_EXTENSION_STATE;
	installed: true;
	theme?: ThemeMode;
	enabledStores?: string[];
}

interface StorageChangeEntry {
	oldValue?: unknown;
	newValue?: unknown;
}

function isValidTheme(value: unknown): value is ThemeMode {
	return value === 'light' || value === 'dark';
}

function normalizeStoreIds(value: unknown): string[] | undefined {
	if (!Array.isArray(value)) return undefined;
	const seen = new Set<string>();
	const result: string[] = [];
	for (const entry of value) {
		if (typeof entry !== 'string') continue;
		const trimmed = entry.trim();
		if (!trimmed || seen.has(trimmed)) continue;
		seen.add(trimmed);
		result.push(trimmed);
	}
	return result;
}

function serializeStores(stores: string[] | undefined): string | undefined {
	return stores === undefined ? undefined : JSON.stringify(stores);
}

function ensureInstalledAttribute(): void {
	const root = document.documentElement;
	if (!root) return;
	if (root.getAttribute('data-daam-extension') !== 'installed') {
		root.setAttribute('data-daam-extension', 'installed');
	}
}

function getTargetOrigin(): string {
	return window.location.origin;
}

function postExtensionState(theme: ThemeMode | undefined, enabledStores: string[] | undefined): void {
	const payload: ExtensionStatePayload = {
		source: BRIDGE_SOURCE,
		type: MSG_EXTENSION_STATE,
		installed: true,
		...(theme !== undefined ? { theme } : {}),
		...(enabledStores !== undefined ? { enabledStores } : {}),
	};
	try {
		window.postMessage(payload, getTargetOrigin());
	} catch {
		// Ignore postMessage failures during teardown.
	}
}

function postPong(): void {
	try {
		window.postMessage(
			{
				source: BRIDGE_SOURCE,
				type: MSG_EXTENSION_PONG,
				installed: true,
			},
			getTargetOrigin(),
		);
	} catch {
		// Ignore postMessage failures during teardown.
	}
}

function dispatchReadyEvent(): void {
	try {
		window.dispatchEvent(new CustomEvent(READY_EVENT_NAME));
	} catch {
		// Ignore event dispatch issues during teardown.
	}
}

export default defineContentScript({
	matches: ['http://localhost:3000/*', 'http://127.0.0.1:3000/*'],
	runAt: 'document_start',
	main(ctx) {
		// Set immediately at document_start so Next.js sees the marker before gating routes.
		ensureInstalledAttribute();

		let disposed = false;
		let lastKnownTheme: ThemeMode | undefined;
		let lastKnownStores: string[] | undefined;
		let lastBroadcastTheme: ThemeMode | undefined;
		let lastBroadcastStoresJson: string | undefined;

		// Track writes initiated from the WebApp so storage.onChanged never echoes them back in a loop.
		let pendingPageTheme: ThemeMode | undefined;
		let pendingPageStoresJson: string | undefined;

		const hasStorageApi = (): boolean =>
			typeof browser !== 'undefined' && Boolean(browser.storage?.local);

		const broadcastState = (
			theme: ThemeMode | undefined,
			enabledStores: string[] | undefined,
			force = false,
		): void => {
			const nextStoresJson = serializeStores(enabledStores);
			if (
				!force &&
				theme === lastBroadcastTheme &&
				nextStoresJson === lastBroadcastStoresJson
			) {
				return;
			}
			lastKnownTheme = theme;
			lastKnownStores = enabledStores;
			lastBroadcastTheme = theme;
			lastBroadcastStoresJson = nextStoresJson;
			postExtensionState(theme, enabledStores);
		};

		const readAndBroadcastStorage = async (force = false): Promise<void> => {
			ensureInstalledAttribute();
			if (!hasStorageApi()) {
				broadcastState(undefined, undefined, force);
				dispatchReadyEvent();
				return;
			}
			try {
				const raw = await browser.storage.local.get([
					THEME_STORAGE_KEY,
					ENABLED_STORES_STORAGE_KEY,
				]);
				if (disposed) return;
				const theme = isValidTheme(raw[THEME_STORAGE_KEY]) ? raw[THEME_STORAGE_KEY] : undefined;
				const enabledStores = normalizeStoreIds(raw[ENABLED_STORES_STORAGE_KEY]);
				broadcastState(theme, enabledStores, force);
			} catch {
				// Extension context may be invalidated after reload; still emit ready attribute safely.
				if (!disposed) {
					broadcastState(lastKnownTheme, lastKnownStores, force);
				}
			}
			if (!disposed) {
				dispatchReadyEvent();
			}
		};

		const handleDomReady = (): void => {
			ensureInstalledAttribute();
			dispatchReadyEvent();
		};

		const onWindowMessage = (event: MessageEvent): void => {
			if (disposed) return;
			if (event.source !== window || event.origin !== window.location.origin) return;
			const rawData: unknown = event.data;
			if (!rawData || typeof rawData !== 'object') return;
			const data = rawData as Record<string, unknown>;

			// Support initial handshake pings issued after React hydrates past document_start.
			if (
				data.type === MSG_EXTENSION_PING &&
				(data.source === WEBAPP_SOURCE || data.source === LEGACY_WEBAPP_SOURCE)
			) {
				ensureInstalledAttribute();
				postPong();
				void readAndBroadcastStorage(true);
				return;
			}

			if (data.source !== WEBAPP_SOURCE || data.type !== MSG_SYNC_SETTINGS) return;
			if (!hasStorageApi()) return;

			const patch: Record<string, unknown> = {};

			if (data.theme !== undefined) {
				if (isValidTheme(data.theme) && data.theme !== lastKnownTheme) {
					patch[THEME_STORAGE_KEY] = data.theme;
					pendingPageTheme = data.theme;
					lastKnownTheme = data.theme;
					lastBroadcastTheme = data.theme;
				}
			}

			if (data.enabledStores !== undefined) {
				const normalized = normalizeStoreIds(data.enabledStores);
				const nextJson = serializeStores(normalized);
				if (normalized !== undefined && nextJson !== serializeStores(lastKnownStores)) {
					patch[ENABLED_STORES_STORAGE_KEY] = normalized;
					pendingPageStoresJson = nextJson;
					lastKnownStores = normalized;
					lastBroadcastStoresJson = nextJson;
				}
			}

			if (Object.keys(patch).length === 0) return;

			browser.storage.local.set(patch).catch(() => {
				if (THEME_STORAGE_KEY in patch) pendingPageTheme = undefined;
				if (ENABLED_STORES_STORAGE_KEY in patch) pendingPageStoresJson = undefined;
			});
		};

		const onStorageChanged = (
			changes: Record<string, StorageChangeEntry>,
			areaName: string,
		): void => {
			if (disposed || areaName !== 'local') return;

			let shouldBroadcast = false;
			let nextTheme = lastKnownTheme;
			let nextStores = lastKnownStores;

			if (THEME_STORAGE_KEY in changes) {
				const rawTheme = changes[THEME_STORAGE_KEY]?.newValue;
				const parsedTheme = isValidTheme(rawTheme) ? rawTheme : undefined;
				if (parsedTheme !== undefined && parsedTheme === pendingPageTheme) {
					pendingPageTheme = undefined;
					lastKnownTheme = parsedTheme;
					lastBroadcastTheme = parsedTheme;
				} else if (parsedTheme !== lastBroadcastTheme) {
					nextTheme = parsedTheme;
					shouldBroadcast = true;
				}
			}

			if (ENABLED_STORES_STORAGE_KEY in changes) {
				const parsedStores = normalizeStoreIds(changes[ENABLED_STORES_STORAGE_KEY]?.newValue);
				const parsedJson = serializeStores(parsedStores);
				if (parsedJson !== undefined && parsedJson === pendingPageStoresJson) {
					pendingPageStoresJson = undefined;
					lastKnownStores = parsedStores;
					lastBroadcastStoresJson = parsedJson;
				} else if (parsedJson !== lastBroadcastStoresJson) {
					nextStores = parsedStores;
					shouldBroadcast = true;
				}
			}

			if (shouldBroadcast) {
				broadcastState(nextTheme, nextStores, true);
			}
		};

		// Re-apply the DOM attribute if Next.js hydration mutates root attributes.
		const observer = new MutationObserver(() => {
			if (!disposed) ensureInstalledAttribute();
		});
		if (document.documentElement) {
			observer.observe(document.documentElement, {
				attributes: true,
				attributeFilter: ['data-daam-extension'],
			});
		}

		window.addEventListener('message', onWindowMessage);
		document.addEventListener('DOMContentLoaded', handleDomReady);
		if (typeof browser !== 'undefined' && browser.storage?.onChanged) {
			browser.storage.onChanged.addListener(onStorageChanged);
		}

		// Announce immediately so early listeners unlock without waiting for storage I/O.
		dispatchReadyEvent();
		void readAndBroadcastStorage(true);

		ctx.onInvalidated(() => {
			disposed = true;
			observer.disconnect();
			window.removeEventListener('message', onWindowMessage);
			document.removeEventListener('DOMContentLoaded', handleDomReady);
			if (typeof browser !== 'undefined' && browser.storage?.onChanged) {
				browser.storage.onChanged.removeListener(onStorageChanged);
			}
		});
	},
});
