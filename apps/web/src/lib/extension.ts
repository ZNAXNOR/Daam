/**
 * Daam Chrome Extension Detection
 *
 * 1. Content script sets `document.documentElement.dataset.daamExtension = 'installed'`
 *    for Daam web app origins.
 * 2. Responds to `window.postMessage({ type: 'DAAM_EXTENSION_PING', source: 'daam-web' }, origin)`
 *    with `DAAM_EXTENSION_PONG`.
 */

export const EXTENSION_PING_TYPE = "DAAM_EXTENSION_PING";
export const EXTENSION_PONG_TYPE = "DAAM_EXTENSION_PONG";

export interface ExtensionHandshakeResult {
	installed: boolean;
	method: "dom_attribute" | "post_message" | "none";
	version?: string;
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
		return Promise.resolve({ installed: true, method: "dom_attribute" });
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
				});
			}
		};

		const timer = setTimeout(() => {
			if (hasExtensionDomAttribute()) {
				finish({ installed: true, method: "dom_attribute" });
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
