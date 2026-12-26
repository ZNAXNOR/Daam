import { beforeEach, describe, expect, it, vi } from "vitest";
import { FlipkartAdapter } from "../src/adapters/flipkart";
import { extractFlipkartPdp } from "../src/extractors/flipkartData";
import { mountChipHost } from "../src/harvesting/marketplaceRuntime";
import { Chip, type ChipState } from "../src/ui/components/Chip";

describe("Flipkart PDP Chip Isolation, Anchor Placement & Below-the-Fold Cards", () => {
	beforeEach(() => {
		document.body.innerHTML = "";
	});

	it("opens Daam popover on click and stops click/pointerdown from bubbling to clickable host parent", () => {
		const hostParent = document.createElement("div");
		let parentClicked = 0;
		let parentPointerDown = 0;
		hostParent.addEventListener("click", () => {
			parentClicked += 1;
		});
		hostParent.addEventListener("pointerdown", () => {
			parentPointerDown += 1;
		});

		const host = document.createElement("div");
		host.id = "daam-chip-host";
		hostParent.appendChild(host);
		document.body.appendChild(hostParent);

		const shadow = host.attachShadow({ mode: "open" });
		const state: ChipState = {
			status: "tracking",
			context: {
				platform: "flipkart",
				productId: "WATHMUP5YYHYZTRR",
				pageUrl: "https://www.flipkart.com/watch/p/itmfb5d0a309d6c8?pid=WATHMUP5YYHYZTRR",
				selectorVersion: "1",
				errorCode: "NONE",
			},
			payload: {
				platform: "flipkart",
				productId: "WATHMUP5YYHYZTRR",
				title: "Smart Watch",
				dealPrice: 668,
				mrp: 3399,
				currency: "INR",
				inStock: true,
				extractionMethod: "dom_selector",
				timestamp: Date.now(),
			},
		};
		new Chip(shadow, state, vi.fn());

		const chipButton = shadow.querySelector<HTMLButtonElement>("button.daam-chip");
		const popover = shadow.querySelector<HTMLElement>(".daam-popover");
		expect(chipButton).not.toBeNull();
		expect(popover?.hasAttribute("hidden")).toBe(true);

		chipButton?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, composed: true }));
		chipButton?.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));

		expect(popover?.hasAttribute("hidden")).toBe(false);
		expect(chipButton?.getAttribute("aria-expanded")).toBe("true");
		expect(parentClicked).toBe(0);
		expect(parentPointerDown).toBe(0);
	});

	it("mounts #daam-chip-host outside clickable [role=button] / cursor:pointer / [data-item-key] Flipkart price wrappers", () => {
		document.body.innerHTML = `
			<div id="right-col">
				<div data-item-key="17"><h1>Roxto Watch</h1></div>
				<div data-item-key="20">
					<a href="/offers" role="button" style="cursor: pointer;">
						<div data-daam-pdp-price="1">₹668</div>
					</a>
				</div>
				<div data-item-key="23">Bank offers</div>
			</div>
		`;
		const priceAnchor = document.querySelector('[data-daam-pdp-price="1"]')!;
		const host = document.createElement("div");
		host.id = "daam-chip-host";

		mountChipHost(priceAnchor, host, "flipkart");

		const rightCol = document.getElementById("right-col")!;
		const children = [...rightCol.children];
		expect(children[1]?.getAttribute("data-item-key")).toBe("20");
		expect(children[2]).toBe(host);
		expect(children[3]?.getAttribute("data-item-key")).toBe("23");
		expect(host.closest("a")).toBeNull();
		expect(host.closest('[role="button"]')).toBeNull();
	});

	it("discovers below-the-fold Flipkart PDP recommendation cards, marks data-daam-price=1, and excludes primary PDP price", () => {
		document.body.innerHTML = `
			<div data-item-key="20">
				<div data-daam-pdp-price="1">₹668</div>
			</div>
			<div data-item-key="32">
				<a href="/similar-watch-1/p/itm1111111111111?pid=WAT1111111111111">
					<img src="https://rukminim2.flixcart.com/image/312/312/watch1.jpg" alt="Image" />
					<div font="default-fk-font-m">VIKINGS Analog Watch</div>
					<div font="default-fk-font-m">₹499</div>
					<div font="default-fk-font-m" style="text-decoration: line-through;">₹1,999</div>
				</a>
				<a href="/similar-watch-2/p/itm2222222222222?pid=WAT2222222222222">
					<img src="https://rukminim2.flixcart.com/image/312/312/watch2.jpg" alt="Image" />
					<div font="default-fk-font-m">MIVAAN Digital Watch</div>
					<div font="default-fk-font-m">₹899</div>
				</a>
			</div>
		`;

		const adapter = new FlipkartAdapter();
		const captured = new Set<string>(["WATHMUP5YYHYZTRR"]);
		const cards = adapter.findAnchorFallbackCards(document, captured);
		expect(cards).toHaveLength(2);

		const items = cards.map((card) => adapter.extractCarouselCard(card)).filter(Boolean);
		expect(items).toHaveLength(2);
		expect(items[0]).toMatchObject({
			productId: "WAT1111111111111",
			title: "VIKINGS Analog Watch",
			dealPrice: 499,
			source: "carousel",
			sourceConfidence: "listing_card",
		});
		expect(items[1]).toMatchObject({
			productId: "WAT2222222222222",
			title: "MIVAAN Digital Watch",
			dealPrice: 899,
			source: "carousel",
			sourceConfidence: "listing_card",
		});

		expect(document.querySelectorAll('[data-daam-price="1"]')).toHaveLength(2);
		expect(
			document.querySelector('[data-daam-pdp-price="1"]')?.hasAttribute("data-daam-price"),
		).toBe(false);
	});

	it("extracts hero dealPrice (₹668) and plain-number MRP (3,399) from sibling [data-item-key] blocks without leaking into Similar Products or offers", () => {
		document.body.innerHTML = `
			<div id="right-col">
				<div data-item-key="17">
					<div><div><div><div><div>
						<h1>ROXTO H9 PRO MAX SMART WATCH Digital Watch</h1>
					</div></div></div></div></div>
				</div>
				<div data-item-key="19">
					<a href="/roxto/product-reviews/itmfb5d0a309d6c8?pid=WATHMUP5YYHYZTRR">3.5 | 1,985</a>
				</div>
				<div data-item-key="20">
					<a href="/offers">
						<div font="default-fk-font-m">80%</div>
						<div font="default-fk-font-m" style="text-decoration: line-through;">3,399</div>
						<div font="default-fk-font-m">₹668</div>
					</a>
				</div>
				<div data-item-key="23">
					<div>Buy at ₹634</div>
				</div>
				<div data-item-key="32">
					<a href="/fastcares-watch/p/itm3333333333333?pid=WAT3333333333333">
						<div font="default-fk-font-m">FastCares Digital Watch</div>
						<div font="default-fk-font-m">₹3,901</div>
						<div font="default-fk-font-m">₹498</div>
					</a>
				</div>
			</div>
		`;

		const url = new URL(
			"https://www.flipkart.com/roxto-h9-pro-max-smart-watch/p/itmfb5d0a309d6c8?pid=WATHMUP5YYHYZTRR",
		);
		const pdp = extractFlipkartPdp(document, url, "flipkart", null);
		expect(pdp).not.toBeNull();
		expect(pdp?.dealPrice).toBe(668);
		expect(pdp?.mrp).toBe(3399);
		expect(document.querySelector('[data-daam-pdp-price="1"]')?.textContent?.trim()).toBe("₹668");
	});

	it("extracts Similar Products card where <a> wraps only title/image and price is in a sibling div", () => {
		document.body.innerHTML = `
			<div data-item-key="32">
				<div class="card-wrapper">
					<a href="/sibling-price-watch/p/itm4444444444444?pid=WAT4444444444444">
						<img src="https://rukminim2.flixcart.com/image/312/312/watch4.jpg" alt="Image" />
						<div font="default-fk-font-m">Sibling Price Watch</div>
					</a>
					<div font="default-fk-font-m">₹599</div>
				</div>
			</div>
		`;

		const adapter = new FlipkartAdapter();
		const link = document.querySelector('a[href*="/p/"]')!;
		const item = adapter.extractCarouselCard(link);
		expect(item).toMatchObject({
			productId: "WAT4444444444444",
			title: "Sibling Price Watch",
			dealPrice: 599,
			source: "carousel",
			sourceConfidence: "listing_card",
		});
		expect(document.querySelectorAll('[data-daam-price="1"]')).toHaveLength(1);
	});
});
