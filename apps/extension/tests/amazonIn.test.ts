import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AmazonInAdapter } from "../src/adapters/amazonIn";

const fixturesDir = path.resolve(__dirname, "fixtures/amazon_in");

function loadFixture(name: string): Document {
	const html = fs.readFileSync(path.join(fixturesDir, name), "utf8");
	document.documentElement.innerHTML = html;
	return document;
}

describe("AmazonInAdapter", () => {
	const adapter = new AmazonInAdapter();

	it("matches amazon.in URLs and normalizes route patterns", () => {
		expect(adapter.matchesUrl(new URL("https://www.amazon.in/dp/B08N5WRWNW"))).toBe(true);
		expect(adapter.matchesUrl(new URL("https://www.flipkart.com/"))).toBe(false);
		expect(
			adapter.normalizeRoutePattern(new URL("https://www.amazon.in/dp/B08N5WRWNW/ref=sr")),
		).toBe("/dp");
		expect(adapter.normalizeRoutePattern(new URL("https://www.amazon.in/s?k=mouse"))).toBe(
			"/s",
		);
	});

	it("extracts PDP payload from offline pdp.html fixture", async () => {
		const doc = loadFixture("pdp.html");
		expect(
			adapter.classifyPage(new URL("https://www.amazon.in/dp/B08N5WRWNW"), doc),
		).toBe("pdp");

		const payload = await adapter.extractPdp(doc);
		expect(payload).not.toBeNull();
		expect(payload?.platform).toBe("amazon_in");
		expect(payload?.productId).toBe("B08N5WRWNW");
		expect(payload?.title).toBe("Logitech Pebble Wireless Mouse");
		expect(payload?.dealPrice).toBe(1295);
		expect(payload?.mrp).toBe(1995);
		expect(payload?.currency).toBe("INR");
		expect(payload?.inStock).toBe(true);
		expect(payload?.sellerId).toBe("A14CZOWI0VEHLG");
		expect(payload?.sellerType).toBe("platform");
	});

	it("extracts primary search cards and anchor-fallback cards from search.html fixture", () => {
		const doc = loadFixture("search.html");
		expect(adapter.classifyPage(new URL("https://www.amazon.in/s?k=mouse"), doc)).toBe(
			"listing",
		);

		const primaryCard = doc.querySelector('div[data-component-type="s-search-result"]');
		expect(primaryCard).not.toBeNull();
		const primaryItem = adapter.extractSearchCard(primaryCard!);
		expect(primaryItem).toMatchObject({
			productId: "B08N5WRWNW",
			title: "Logitech Pebble Mouse",
			dealPrice: 1295,
			mrp: 1995,
			currency: "INR",
			source: "search",
		});

		const captured = new Set<string>(["B08N5WRWNW"]);
		const fallbackCards = adapter.findAnchorFallbackCards(doc, captured);
		expect(fallbackCards.length).toBe(1);
		const fallbackItem = adapter.extractAnchorFallbackCard(fallbackCards[0]!);
		expect(fallbackItem).toMatchObject({
			productId: "B09V3KXJPB",
			title: "Echo Dot 5th Gen",
			dealPrice: 4499,
			currency: "INR",
			source: "search",
		});
	});

	it("extracts carousel/deal cards from deals.html fixture", () => {
		const doc = loadFixture("deals.html");
		const card = doc.querySelector(".a-carousel-card");
		expect(card).not.toBeNull();
		const item = adapter.extractCarouselCard(card!);
		expect(item).toMatchObject({
			productId: "B07XJ8C8F5",
			title: "Fire TV Stick",
			dealPrice: 2999,
			currency: "INR",
			source: "carousel",
		});
	});

	it("extracts productId from URLs and card elements with zero full-card scraping", () => {
		expect(
			adapter.extractProductIdFromUrl(new URL("https://www.amazon.in/dp/B08N5WRWNW/ref=sr")),
		).toBe("B08N5WRWNW");
		expect(
			adapter.extractProductIdFromUrl(
				new URL("https://www.amazon.in/gp/product/b09v3kxjpb?psc=1"),
			),
		).toBe("B09V3KXJPB");
		expect(
			adapter.extractProductIdFromUrl(new URL("https://www.amazon.in/s?k=mouse")),
		).toBeNull();

		const searchDoc = loadFixture("search.html");
		const primaryCard = searchDoc.querySelector('div[data-component-type="s-search-result"]');
		expect(primaryCard).not.toBeNull();
		expect(adapter.extractCardProductId(primaryCard!)).toBe("B08N5WRWNW");

		const dealsDoc = loadFixture("deals.html");
		const carouselCard = dealsDoc.querySelector(".a-carousel-card");
		expect(carouselCard).not.toBeNull();
		expect(adapter.extractCardProductId(carouselCard!)).toBe("B07XJ8C8F5");
	});
});
