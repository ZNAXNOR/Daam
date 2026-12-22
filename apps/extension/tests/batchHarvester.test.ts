import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AmazonInAdapter } from "../src/adapters/amazonIn";
import { BatchHarvester } from "../src/harvesting/batchHarvester";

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
});
