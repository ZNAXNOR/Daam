import { isAllowedCatalogUrl } from "./privacyGuard";

export interface MainWorldTapConfig {
	channelToken: string;
	urlAllowPatterns: string[];
	hydrationGlobals?: string[];
	nextDataScriptId?: string;
	maxPayloadBytes?: number;
}

export interface MainWorldBridgeMessage {
	channelToken: string;
	kind: "fetch" | "xhr" | "hydration";
	url: string;
	globalKey?: string;
	payload: unknown;
}

const DEFAULT_MAX_PAYLOAD_BYTES = 512_000;
const MAX_REPLAY_BUFFER = 15;

function compilePatterns(patterns: string[]): RegExp[] {
	const compiled: RegExp[] = [];
	for (const raw of patterns) {
		try {
			compiled.push(new RegExp(raw, "i"));
		} catch {
			// Ignore invalid regex strings from remote/adapter config.
		}
	}
	return compiled;
}

function safeCloneJson(value: unknown, maxBytes: number): unknown | null {
	try {
		const serialized = JSON.stringify(value);
		if (!serialized || serialized.length > maxBytes) {
			return null;
		}
		return JSON.parse(serialized) as unknown;
	} catch {
		return null;
	}
}

function resolveRequestUrl(input: RequestInfo | URL): string {
	if (typeof input === "string") {
		return input;
	}
	if (input instanceof URL) {
		return input.href;
	}
	return input.url;
}

export function installMainWorldTap(config: MainWorldTapConfig): void {
	try {
		const maxPayloadBytes = config.maxPayloadBytes ?? DEFAULT_MAX_PAYLOAD_BYTES;
		const allowPatterns = compilePatterns(config.urlAllowPatterns);
		const targetOrigin = window.location.origin;
		const replayBuffer: MainWorldBridgeMessage[] = [];
		let bridgeReady = false;

		const handleBridgeReady = (event: MessageEvent): void => {
			if (event.source !== window || event.origin !== targetOrigin) {
				return;
			}
			const data = event.data as Record<string, unknown> | null | undefined;
			if (
				!data ||
				typeof data !== "object" ||
				data.channelToken !== config.channelToken ||
				data.kind !== "BRIDGE_READY"
			) {
				return;
			}
			bridgeReady = true;
			window.removeEventListener("message", handleBridgeReady);
			const pending = replayBuffer.splice(0, replayBuffer.length);
			for (const buffered of pending) {
				try {
					window.postMessage(buffered, targetOrigin);
				} catch {
					// Never throw into host page execution.
				}
			}
		};
		window.addEventListener("message", handleBridgeReady);

		const postPayload = (
			kind: MainWorldBridgeMessage["kind"],
			url: string,
			payload: unknown,
			globalKey?: string,
		): void => {
			try {
				const message: MainWorldBridgeMessage = {
					channelToken: config.channelToken,
					kind,
					url,
					...(globalKey ? { globalKey } : {}),
					payload,
				};
				if (!bridgeReady) {
					if (replayBuffer.length >= MAX_REPLAY_BUFFER) {
						replayBuffer.shift();
					}
					replayBuffer.push(message);
					return;
				}
				window.postMessage(message, targetOrigin);
			} catch {
				// Never throw into host page execution.
			}
		};

		// 1. Non-destructive window.fetch tap
		if (typeof window.fetch === "function" && allowPatterns.length > 0) {
			const originalFetch = window.fetch;
			window.fetch = function daamFetchTap(
				input: RequestInfo | URL,
				init?: RequestInit,
			): Promise<Response> {
				const responsePromise = originalFetch.call(this, input, init);
				try {
					const requestUrl = resolveRequestUrl(input);
					if (isAllowedCatalogUrl(requestUrl, allowPatterns)) {
						void responsePromise
							.then(async (response) => {
								try {
									if (!response.ok) {
										return;
									}
									const contentType = response.headers.get("content-type") ?? "";
									if (!contentType.toLowerCase().includes("json")) {
										return;
									}
									const text = await response.clone().text();
									if (!text || text.length > maxPayloadBytes) {
										return;
									}
									const parsed = JSON.parse(text) as unknown;
									postPayload("fetch", response.url || requestUrl, parsed);
								} catch {
									// Ignore clone/parse errors.
								}
							})
							.catch(() => undefined);
					}
				} catch {
					// Never interfere with host fetch.
				}
				return responsePromise;
			};
		}

		// 2. Non-destructive XMLHttpRequest tap
		if (typeof XMLHttpRequest !== "undefined" && allowPatterns.length > 0) {
			const xhrUrlMap = new WeakMap<XMLHttpRequest, string>();
			const originalOpen = XMLHttpRequest.prototype.open;
			const originalSend = XMLHttpRequest.prototype.send;

			XMLHttpRequest.prototype.open = function daamXhrOpen(
				method: string,
				url: string | URL,
				async: boolean = true,
				username?: string | null,
				password?: string | null,
			): void {
				try {
					const resolved = typeof url === "string" ? url : url.href;
					xhrUrlMap.set(this, resolved);
				} catch {
					// Ignore
				}
				originalOpen.call(
					this,
					method,
					url,
					Boolean(async),
					username ?? null,
					password ?? null,
				);
			};

			XMLHttpRequest.prototype.send = function daamXhrSend(
				body?: Document | XMLHttpRequestBodyInit | null,
			): void {
				try {
					const requestUrl = xhrUrlMap.get(this) ?? "";
					if (isAllowedCatalogUrl(requestUrl, allowPatterns)) {
						this.addEventListener(
							"load",
							() => {
								try {
									if (this.status < 200 || this.status >= 300) {
										return;
									}
									const contentType = this.getResponseHeader("content-type") ?? "";
									if (!contentType.toLowerCase().includes("json")) {
										return;
									}
									if (this.responseType === "json") {
										const cloned = safeCloneJson(this.response, maxPayloadBytes);
										if (cloned !== null) {
											postPayload("xhr", this.responseURL || requestUrl, cloned);
										}
										return;
									}
									if (this.responseType === "" || this.responseType === "text") {
										const text = this.responseText;
										if (!text || text.length > maxPayloadBytes) {
											return;
										}
										const parsed = JSON.parse(text) as unknown;
										postPayload("xhr", this.responseURL || requestUrl, parsed);
									}
								} catch {
									// Ignore parse/clone errors.
								}
							},
							{ once: true },
						);
					}
				} catch {
					// Never interfere with host XHR.
				}
				originalSend.call(this, body);
			};
		}

		// 3. Hydration global trap (captures state before React/framework clears it)
		for (const globalKey of config.hydrationGlobals ?? []) {
			try {
				const win = window as unknown as Record<string, unknown>;
				if (globalKey in win && win[globalKey] !== undefined) {
					const cloned = safeCloneJson(win[globalKey], maxPayloadBytes);
					if (cloned !== null) {
						postPayload("hydration", window.location.href, cloned, globalKey);
					}
					continue;
				}
				let currentValue: unknown = undefined;
				Object.defineProperty(window, globalKey, {
					configurable: true,
					enumerable: true,
					get() {
						return currentValue;
					},
					set(nextValue: unknown) {
						currentValue = nextValue;
						const cloned = safeCloneJson(nextValue, maxPayloadBytes);
						if (cloned !== null) {
							postPayload("hydration", window.location.href, cloned, globalKey);
						}
					},
				});
			} catch {
				// Ignore non-configurable globals.
			}
		}

		// 4. Optional #__NEXT_DATA__ script reader
		if (config.nextDataScriptId) {
			const scriptId = config.nextDataScriptId;
			const readNextData = (): void => {
				try {
					const el = document.getElementById(scriptId);
					const raw = el?.textContent?.trim();
					if (!raw || raw.length > maxPayloadBytes) {
						return;
					}
					const parsed = JSON.parse(raw) as unknown;
					postPayload("hydration", window.location.href, parsed, scriptId);
				} catch {
					// Ignore malformed script tag.
				}
			};
			if (document.readyState === "loading") {
				document.addEventListener("DOMContentLoaded", readNextData, { once: true });
			} else {
				readNextData();
			}
		}
	} catch {
		// Never throw from MAIN world tap.
	}
}
