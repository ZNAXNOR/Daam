import { StorePlatformSchema, type StorePlatform } from "@daam/contracts";

/**
 * Daam Chrome Extension Detection & Origin-Scoped Bridge Client
 *
 * 1. Content script (`web-bridge.content.ts`) sets
 *    `document.documentElement.dataset.daamExtension = 'installed'` for Daam web origins.
 * 2. Responds to `window.postMessage({ type: 'DAAM_EXTENSION_PING', source: 'daam-web' }, origin)`
 *    with `DAAM_EXTENSION_PONG`.
 * 3. Handles typed RPC (`DAAM_EXT_GET_POST_PREFS`, `DAAM_EXT_SET_POST_PREFS`) for per-store
 *    anonymous contribution (`POST`) toggles.
 */

export const EXTENSION_PING_TYPE = "DAAM_EXTENSION_PING";
export const EXTENSION_PONG_TYPE = "DAAM_EXTENSION_PONG";
export const EXTENSION_READY_TYPE = "DAAM_EXTENSION_READY";
export const EXT_GET_POST_PREFS_TYPE = "DAAM_EXT_GET_POST_PREFS";
export const EXT_SET_POST_PREFS_TYPE = "DAAM_EXT_SET_POST_PREFS";
export const EXT_POST_PREFS_RESULT_TYPE = "DAAM_EXT_POST_PREFS_RESULT";

export interface ExtensionHandshakeResult {
	installed: boolean;
	method: "dom_attribute" | "post_message" | "none";
	version?: string;
	capabilities?: string[];
}

export interface ExtensionPingResult {
	installed: boolean;
	version?: string;
	capabilities?: string[];
}

export interface ExtensionPostPrefsResult {
	ok: boolean;
	disabledPlatforms: StorePlatform[];
	disabledChipPlatforms: StorePlatform[];
}

function sanitizePlatforms(raw: unknown): StorePlatform[] {
	if (!Array.isArray(raw)) return [];
	const seen = new Set<StorePlatform>();
	for (const entry of raw) {
		const parsed = StorePlatformSchema.safeParse(entry);
		if (parsed.success) seen.add(parsed.data);
	}
	return Array.from(seen);
}

export function hasExtensionDomAttribute(): boolean {
	if (typeof document === "undefined") return false;
	return document.documentElement.dataset.daamExtension === "installed";
}

export function detectDaamExtension(timeoutMs = 350): Promise<ExtensionHandshakeResult> {
	if (typeof window === "undefined") {
		return Promise.resolve({ installed: false, method: "none" });
	}

	if (hasExtensionDomAttribute()) {
		const version = document.documentElement.dataset.daamExtensionVersion;
		return Promise.resolve({
			installed: true,
			method: "dom_attribute",
			...(version ? { version } : {}),
		});
	}

	return new Promise<ExtensionHandshakeResult>((resolve) => {
		let settled = false;

		const finish = (result: ExtensionHandshakeResult) => {
			if (settled) return;
			settled = true;
			window.removeEventListener("message", onMessage);
			clearTimeout(timer);
			resolve(result);
		};

		const onMessage = (event: MessageEvent) => {
			if (event.source !== window || event.origin !== window.location.origin) return;
			const data = event.data as Record<string, unknown> | null;
			if (data && data.type === EXTENSION_PONG_TYPE) {
				finish({
					installed: true,
					method: "post_message",
					version: typeof data.version === "string" ? data.version : undefined,
					capabilities: Array.isArray(data.capabilities)
						? data.capabilities.filter((c): c is string => typeof c === "string")
						: undefined,
				});
			}
		};

		const timer = setTimeout(() => {
			if (hasExtensionDomAttribute()) {
				const version = document.documentElement.dataset.daamExtensionVersion;
				finish({
					installed: true,
					method: "dom_attribute",
					...(version ? { version } : {}),
				});
			} else {
				finish({ installed: false, method: "none" });
			}
		}, timeoutMs);

		window.addEventListener("message", onMessage);
		try {
			window.postMessage(
				{ type: EXTENSION_PING_TYPE, source: "daam-web" },
				window.location.origin,
			);
		} catch {
			finish({ installed: false, method: "none" });
		}
	});
}

export async function pingExtension(timeoutMs = 500): Promise<ExtensionPingResult> {
	if (typeof window === "undefined") {
		return { installed: false };
	}

	return new Promise<ExtensionPingResult>((resolve) => {
		let settled = false;

		const finish = (result: ExtensionPingResult) => {
			if (settled) return;
			settled = true;
			window.removeEventListener("message", onMessage);
			clearTimeout(timer);
			resolve(result);
		};

		const onMessage = (event: MessageEvent) => {
			if (event.source !== window || event.origin !== window.location.origin) return;
			const data = event.data as Record<string, unknown> | null;
			if (
				data &&
				data.source === "daam-extension" &&
				(data.type === EXTENSION_PONG_TYPE || data.type === EXTENSION_READY_TYPE)
			) {
				finish({
					installed: true,
					version: typeof data.version === "string" ? data.version : undefined,
					capabilities: Array.isArray(data.capabilities)
						? data.capabilities.filter((c): c is string => typeof c === "string")
						: undefined,
				});
			}
		};

		const timer = setTimeout(() => {
			if (hasExtensionDomAttribute()) {
				finish({
					installed: true,
					version: document.documentElement.dataset.daamExtensionVersion,
				});
			} else {
				finish({ installed: false });
			}
		}, timeoutMs);

		window.addEventListener("message", onMessage);
		try {
			window.postMessage(
				{ type: EXTENSION_PING_TYPE, source: "daam-web" },
				window.location.origin,
			);
		} catch {
			finish({ installed: false });
		}
	});
}

function sendPostPrefsRpc(
	payload: Record<string, unknown>,
	timeoutMs = 1500,
): Promise<ExtensionPostPrefsResult> {
	if (typeof window === "undefined") {
		return Promise.resolve({
			ok: false,
			disabledPlatforms: [],
			disabledChipPlatforms: [],
		});
	}

	const requestId =
		typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
			? crypto.randomUUID()
			: `${Date.now()}-${Math.random().toString(36).slice(2)}`;

	return new Promise<ExtensionPostPrefsResult>((resolve) => {
		let settled = false;

		const finish = (result: ExtensionPostPrefsResult) => {
			if (settled) return;
			settled = true;
			window.removeEventListener("message", onMessage);
			clearTimeout(timer);
			resolve(result);
		};

		const onMessage = (event: MessageEvent) => {
			if (event.source !== window || event.origin !== window.location.origin) return;
			const data = event.data as Record<string, unknown> | null;
			if (
				data &&
				data.source === "daam-extension" &&
				data.type === EXT_POST_PREFS_RESULT_TYPE &&
				data.requestId === requestId
			) {
				finish({
					ok: data.ok === true,
					disabledPlatforms: sanitizePlatforms(data.disabledPlatforms),
					disabledChipPlatforms: sanitizePlatforms(data.disabledChipPlatforms),
				});
			}
		};

		const timer = setTimeout(() => {
			finish({ ok: false, disabledPlatforms: [], disabledChipPlatforms: [] });
		}, timeoutMs);

		window.addEventListener("message", onMessage);
		try {
			window.postMessage(
				{
					...payload,
					source: "daam-web",
					requestId,
				},
				window.location.origin,
			);
		} catch {
			finish({ ok: false, disabledPlatforms: [], disabledChipPlatforms: [] });
		}
	});
}

export function getExtensionPostPrefs(
	timeoutMs = 1500,
): Promise<ExtensionPostPrefsResult> {
	return sendPostPrefsRpc({ type: EXT_GET_POST_PREFS_TYPE }, timeoutMs);
}

export function setExtensionPostPrefs(
	disabledPlatforms: readonly StorePlatform[],
	disabledChipPlatforms?: readonly StorePlatform[],
	timeoutMs = 1500,
): Promise<ExtensionPostPrefsResult> {
	return sendPostPrefsRpc(
		{
			type: EXT_SET_POST_PREFS_TYPE,
			disabledPlatforms: sanitizePlatforms(disabledPlatforms),
			...(disabledChipPlatforms !== undefined
				? { disabledChipPlatforms: sanitizePlatforms(disabledChipPlatforms) }
				: {}),
		},
		timeoutMs,
	);
}
