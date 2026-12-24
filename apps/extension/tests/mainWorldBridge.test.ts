import { afterEach, describe, expect, it, vi } from "vitest";
import {
	createIsolatedBridge,
	type BridgePayloadEvent,
} from "../src/bridge/isolatedBridge";
import { installMainWorldTap } from "../src/bridge/mainWorldTap";

describe("MAIN-world bridge replay & privacy", () => {
	const originalFetch = window.fetch;
	const originalPostMessage = window.postMessage;

	afterEach(() => {
		window.fetch = originalFetch;
		window.postMessage = originalPostMessage;
		delete (window as unknown as Record<string, unknown>).__TEST_HYDRATION__;
		vi.restoreAllMocks();
	});

	it("buffers early hydration and fetch payloads until BRIDGE_READY and replays them once", async () => {
		const happyDom = (window as unknown as { happyDOM?: { setURL: (url: string) => void } })
			.happyDOM;
		happyDom?.setURL("https://www.flipkart.com/search?q=milk");
		window.postMessage = ((data: unknown, targetOrigin?: string) => {
			queueMicrotask(() => {
				window.dispatchEvent(
					new MessageEvent("message", {
						data,
						origin:
							targetOrigin && targetOrigin !== "*"
								? targetOrigin
								: window.location.origin,
						source: window,
					}),
				);
			});
		}) as typeof window.postMessage;
		const channelToken = `test-channel-${Date.now()}`;
		const win = window as unknown as Record<string, unknown>;
		win.__TEST_HYDRATION__ = {
			pageDataV4: { page: { data: { ok: true } } },
		};

		const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
			const url = typeof input === "string" ? input : input.toString();
			return new Response(JSON.stringify({ url, items: [1, 2] }), {
				status: 200,
				headers: { "content-type": "application/json" },
			});
		});
		window.fetch = fetchMock as unknown as typeof window.fetch;

		installMainWorldTap({
			channelToken,
			hydrationGlobals: ["__TEST_HYDRATION__"],
			urlAllowPatterns: ["/api/\\d+/page/fetch\\b"],
		});

		// Trigger an early fetch before isolatedBridge mounts
		await window.fetch("https://www.flipkart.com/api/4/page/fetch");
		await new Promise((resolve) => setTimeout(resolve, 10));

		const received: BridgePayloadEvent[] = [];
		const bridge = createIsolatedBridge({
			channelToken,
			onPayload: (event) => received.push(event),
		});

		// Allow happy-dom postMessage microtasks/tasks to flush
		await new Promise((resolve) => setTimeout(resolve, 30));

		expect(received.length).toBe(2);
		expect(received[0]?.kind).toBe("hydration");
		expect(received[0]?.globalKey).toBe("__TEST_HYDRATION__");
		expect(received[1]?.kind).toBe("fetch");
		expect(received[1]?.url).toContain("/api/4/page/fetch");

		// Subsequent fetch streams directly without replaying old buffered items
		await window.fetch("https://www.flipkart.com/api/4/page/fetch?page=2");
		await new Promise((resolve) => setTimeout(resolve, 30));
		expect(received.length).toBe(3);

		bridge.dispose();
	});

	it("never taps private /checkout or /orders URLs", async () => {
		const channelToken = `test-private-${Date.now()}`;
		const fetchMock = vi.fn(async () => {
			return new Response(JSON.stringify({ secret: true }), {
				status: 200,
				headers: { "content-type": "application/json" },
			});
		});
		window.fetch = fetchMock as unknown as typeof window.fetch;

		installMainWorldTap({
			channelToken,
			urlAllowPatterns: [".*"],
		});

		const received: BridgePayloadEvent[] = [];
		const bridge = createIsolatedBridge({
			channelToken,
			onPayload: (event) => received.push(event),
		});

		await window.fetch("https://www.flipkart.com/checkout/init");
		await window.fetch("https://www.flipkart.com/orders/OD123");
		await new Promise((resolve) => setTimeout(resolve, 30));

		expect(received).toHaveLength(0);
		bridge.dispose();
	});
});
