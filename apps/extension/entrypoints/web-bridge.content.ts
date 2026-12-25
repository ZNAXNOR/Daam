import { StorePlatformSchema, type StorePlatform } from "@daam/contracts";

const CAPABILITIES = ["store_post_controls"] as const;
const BRIDGE_SENTINEL = "__daamWebBridgeLoaded";

interface WebPingMessage {
	type: "DAAM_EXTENSION_PING";
	source: "daam-web";
}

interface WebGetPostPrefsMessage {
	type: "DAAM_EXT_GET_POST_PREFS";
	source: "daam-web";
	requestId: string;
}

interface WebSetPostPrefsMessage {
	type: "DAAM_EXT_SET_POST_PREFS";
	source: "daam-web";
	requestId: string;
	disabledPlatforms: unknown;
	disabledChipPlatforms?: unknown;
}

function isValidRequestId(value: unknown): value is string {
	return typeof value === "string" && value.trim().length > 0 && value.length <= 128;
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

export default defineContentScript({
	matches: [
		"http://localhost/*",
		"http://127.0.0.1/*",
		"https://daam.shop/*",
		"https://*.daam.shop/*",
	],
	runAt: "document_start",
	main() {
		const win = window as unknown as Record<string, unknown>;
		if (win[BRIDGE_SENTINEL] === true) {
			return;
		}
		win[BRIDGE_SENTINEL] = true;

		const version = browser.runtime.getManifest().version;
		const root = document.documentElement;
		if (root) {
			root.dataset.daamExtension = "installed";
			root.dataset.daamExtensionVersion = version;
		}

		window.addEventListener("message", (event: MessageEvent) => {
			if (event.source !== window || event.origin !== window.location.origin) {
				return;
			}
			const data = event.data as Record<string, unknown> | null;
			if (!data || typeof data !== "object" || data.source !== "daam-web") {
				return;
			}

			if (data.type === "DAAM_EXTENSION_PING") {
				const _ping = data as unknown as WebPingMessage;
				void _ping;
				window.postMessage(
					{
						type: "DAAM_EXTENSION_PONG",
						source: "daam-extension",
						version,
						capabilities: [...CAPABILITIES],
					},
					window.location.origin,
				);
				return;
			}

			if (data.type === "DAAM_EXT_GET_POST_PREFS" && isValidRequestId(data.requestId)) {
				const msg = data as unknown as WebGetPostPrefsMessage;
				void browser.runtime
					.sendMessage({ type: "GET_POST_PREFS" })
					.then((res: unknown) => {
						const resObj = res as {
							disabledPlatforms?: unknown;
							disabledChipPlatforms?: unknown;
						} | null;
						const disabledPlatforms = sanitizePlatforms(resObj?.disabledPlatforms);
						const disabledChipPlatforms = sanitizePlatforms(
							resObj?.disabledChipPlatforms,
						);
						window.postMessage(
							{
								type: "DAAM_EXT_POST_PREFS_RESULT",
								source: "daam-extension",
								requestId: msg.requestId,
								ok: true,
								disabledPlatforms,
								disabledChipPlatforms,
							},
							window.location.origin,
						);
					})
					.catch(() => {
						window.postMessage(
							{
								type: "DAAM_EXT_POST_PREFS_RESULT",
								source: "daam-extension",
								requestId: msg.requestId,
								ok: false,
								disabledPlatforms: [],
								disabledChipPlatforms: [],
							},
							window.location.origin,
						);
					});
				return;
			}

			if (data.type === "DAAM_EXT_SET_POST_PREFS" && isValidRequestId(data.requestId)) {
				const msg = data as unknown as WebSetPostPrefsMessage;
				const sanitized = sanitizePlatforms(msg.disabledPlatforms);
				const sanitizedChips =
					msg.disabledChipPlatforms !== undefined
						? sanitizePlatforms(msg.disabledChipPlatforms)
						: undefined;
				void browser.runtime
					.sendMessage({
						type: "SET_POST_PREFS",
						disabledPlatforms: sanitized,
						...(sanitizedChips !== undefined
							? { disabledChipPlatforms: sanitizedChips }
							: {}),
					})
					.then((res: unknown) => {
						const resObj = res as {
							disabledPlatforms?: unknown;
							disabledChipPlatforms?: unknown;
						} | null;
						const disabledPlatforms = sanitizePlatforms(resObj?.disabledPlatforms);
						const disabledChipPlatforms = sanitizePlatforms(
							resObj?.disabledChipPlatforms,
						);
						window.postMessage(
							{
								type: "DAAM_EXT_POST_PREFS_RESULT",
								source: "daam-extension",
								requestId: msg.requestId,
								ok: true,
								disabledPlatforms,
								disabledChipPlatforms,
							},
							window.location.origin,
						);
					})
					.catch(() => {
						window.postMessage(
							{
								type: "DAAM_EXT_POST_PREFS_RESULT",
								source: "daam-extension",
								requestId: msg.requestId,
								ok: false,
								disabledPlatforms: [],
								disabledChipPlatforms: [],
							},
							window.location.origin,
						);
					});
			}
		});

		window.postMessage(
			{
				type: "DAAM_EXTENSION_READY",
				source: "daam-extension",
				version,
				capabilities: [...CAPABILITIES],
			},
			window.location.origin,
		);
	},
});
