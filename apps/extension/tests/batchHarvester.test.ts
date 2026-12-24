import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AmazonInAdapter } from "../src/adapters/amazonIn";
import { FlipkartAdapter } from "../src/adapters/flipkart";
import { BatchHarvester } from "../src/harvesting/batchHarvester";
import * as messaging from "../src/utils/messaging";

describe("BatchHarvester detached DOM pruning", () => {
	const observeMock = vi.fn();
	const unobserveMock = vi.fn();
	const disconnectMock = vi.fn();
	let intersectionCallback: IntersectionObserverCallback | null = null;

	beforeEach(() => {
		vi.useFakeTimers();
		vi.clearAllMocks();
		intersectionCallback = null;

		class MockIntersectionObserver {
			constructor(cb: IntersectionObserverCallback) {
				intersectionCallback = cb;
			}
			observe = observeMock;
			unobserve = unobserveMock;
			disconnect = disconnectMock;
		}
		vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		document.body.innerHTML = "";
	});

	it("prunes disconnected cards from internal collections and calls unobserve()", () => {
		document.body.innerHTML = `
			<div class="s-main-slot">
				<div data-component-type="s-search-result" data-asin="B08N5WRWNW">
					<a href="/dp/B08N5WRWNW"><span>Mouse</span></a>
					<span class="a-price"><span class="a-offscreen">₹999</span></span>
				</div>
			</div>
		`;
		const card = document.querySelector('[data-asin="B08N5WRWNW"]')!;
		const harvester = new BatchHarvester({
			adapter: new AmazonInAdapter(),
			pageType: "listing",
			selectorVersion: "2026.12.2",
			isExcludedUrl: () => false,
		});

		harvester.start();
		expect(observeMock).toHaveBeenCalledWith(card);

		// Simulate card entering viewport so cardsByAsin & visibleCards retain it.
		intersectionCallback?.(
			[{ target: card, isIntersecting: true } as unknown as IntersectionObserverEntry],
			{} as IntersectionObserver,
		);

		// Detach the card (simulating Amazon AJAX pagination/filter swap).
		card.remove();
		const prunedCount = harvester.pruneDetachedElements();

		expect(prunedCount).toBeGreaterThanOrEqual(1);
		expect(unobserveMock).toHaveBeenCalledWith(card);

		harvester.teardown();
		expect(disconnectMock).toHaveBeenCalled();
	});

	it("mounts .daam-mb-badge next to [data-daam-price='1'] on Flipkart [data-id] cards when GET_MINI_VERDICTS returns a steady verdict", async () => {
		Object.defineProperty(document, "readyState", {
			value: "complete",
			configurable: true,
		});
		document.body.innerHTML = `
			<div id="container">
				<div data-id="ACCGVUZSRXGPY8S6">
					<a href="/wireless-mouse/p/itm123?pid=ACCGVUZSRXGPY8S6" style="display: contents">
						<span>Logitech Wireless Mouse</span>
					</a>
					<div class="price-row">
						<div class="price-val">₹599</div>
						<div class="mrp-val">₹999</div>
						<div class="disc-val">40% off</div>
					</div>
				</div>
			</div>
		`;

		const card = document.querySelector('[data-id="ACCGVUZSRXGPY8S6"]')!;
		const priceDiv = card.querySelector(".price-val") as HTMLElement;
		const link = card.querySelector("a") as HTMLElement;
		// Simulate live browser: display:contents link has 0 client rects, price div is visible.
		link.getClientRects = () => [] as unknown as DOMRectList;
		priceDiv.getClientRects = () =>
			[{ width: 40, height: 18 }] as unknown as DOMRectList;

		const sendSpy = vi
			.spyOn(messaging, "sendRuntimeMessage")
			.mockImplementation(async (msg: unknown) => {
				const typed = msg as { type?: string };
				if (typed.type === "GET_MINI_VERDICTS") {
					return {
						verdicts: {
							ACCGVUZSRXGPY8S6: {
								code: "steady",
								tone: "neutral",
								label: "Steady",
								medianPrice: 599,
							},
						},
					};
				}
				return { ingestedCount: 1, skippedCount: 0, verdicts: {} };
			});

		const rafCallbacks: FrameRequestCallback[] = [];
		vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
			rafCallbacks.push(cb);
			return rafCallbacks.length;
		});
		vi.stubGlobal("requestIdleCallback", (cb: IdleRequestCallback) =>
			window.setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 50 }), 0),
		);

		const harvester = new BatchHarvester({
			adapter: new FlipkartAdapter(),
			pageType: "listing",
			selectorVersion: "2026.12.2",
			isExcludedUrl: () => false,
		});

		harvester.start();
		intersectionCallback?.(
			[{ target: card, isIntersecting: true } as unknown as IntersectionObserverEntry],
			{} as IntersectionObserver,
		);

		// Fast Read Lane: debounce (100ms) -> GET_MINI_VERDICTS resolves before Backseat Write Lane marks [data-daam-price="1"].
		await vi.advanceTimersByTimeAsync(150);
		expect(sendSpy).toHaveBeenCalledWith(
			expect.objectContaining({
				type: "GET_MINI_VERDICTS",
				platform: "flipkart",
				ids: ["ACCGVUZSRXGPY8S6"],
			}),
		);
		while (rafCallbacks.length > 0) {
			rafCallbacks.shift()?.(performance.now());
		}

		// Backseat Write Lane: waitForPageQuiet + scheduler slices mark [data-daam-price="1"] and re-schedule cached verdict badge.
		window.dispatchEvent(new Event("load"));
		for (let step = 0; step < 12; step += 1) {
			await vi.advanceTimersByTimeAsync(500);
			while (rafCallbacks.length > 0) {
				rafCallbacks.shift()?.(performance.now());
			}
		}

		expect(priceDiv.getAttribute("data-daam-price")).toBe("1");
		const badge = card.querySelector(".daam-mb-badge") as HTMLElement | null;
		expect(badge).not.toBeNull();
		expect(badge?.dataset.tone).toBe("neutral");
		expect(badge?.textContent).toBe("–");
		expect(priceDiv.nextElementSibling).toBe(badge);

		harvester.teardown();
		sendSpy.mockRestore();
	});
});
