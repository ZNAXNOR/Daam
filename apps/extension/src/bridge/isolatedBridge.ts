import type { MainWorldBridgeMessage } from "./mainWorldTap";

export interface BridgePayloadEvent {
	kind: "fetch" | "xhr" | "hydration";
	url: string;
	globalKey?: string;
	payload: unknown;
}

export interface IsolatedBridgeOptions {
	channelToken: string;
	onPayload: (event: BridgePayloadEvent) => void;
}

export interface IsolatedBridgeHandle {
	dispose(): void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isBridgeMessage(
	value: unknown,
	channelToken: string,
): value is MainWorldBridgeMessage {
	if (!isRecord(value)) {
		return false;
	}
	return (
		value.channelToken === channelToken &&
		(value.kind === "fetch" || value.kind === "xhr" || value.kind === "hydration") &&
		typeof value.url === "string" &&
		(value.globalKey === undefined || typeof value.globalKey === "string")
	);
}

export function createIsolatedBridge(options: IsolatedBridgeOptions): IsolatedBridgeHandle {
	const handleMessage = (event: MessageEvent): void => {
		if (event.source !== window || event.origin !== window.location.origin) {
			return;
		}
		if (!isBridgeMessage(event.data, options.channelToken)) {
			return;
		}
		options.onPayload({
			kind: event.data.kind,
			url: event.data.url,
			...(event.data.globalKey ? { globalKey: event.data.globalKey } : {}),
			payload: event.data.payload,
		});
	};

	window.addEventListener("message", handleMessage);
	try {
		window.postMessage(
			{
				channelToken: options.channelToken,
				kind: "BRIDGE_READY",
			},
			window.location.origin,
		);
	} catch {
		// Ignore postMessage failures in restricted contexts.
	}

	return {
		dispose(): void {
			window.removeEventListener("message", handleMessage);
		},
	};
}
