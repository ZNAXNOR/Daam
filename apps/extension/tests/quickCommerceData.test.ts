import { LocationKeySchema } from "@daam/contracts";
import { describe, expect, it } from "vitest";
import {
	extractQuickCommercePdpFallback,
	extractSafeLocationKey,
	normalizePriceRupees,
	parseQuickCommercePackAttributes,
} from "../src/extractors/quickCommerceData";

describe("quickCommerceData helpers", () => {
	it("parses single, multipack, and Pack of N Indian grocery sizes", () => {
		expect(parseQuickCommercePackAttributes("Amul Milk 2 x 500 g")).toEqual({
			packSize: "2 x 500 g",
			unitQty: 1000,
			unit: "g",
		});
		expect(parseQuickCommercePackAttributes("Ashirvaad Atta 1 kg")).toEqual({
			packSize: "1 kg",
			unitQty: 1,
			unit: "kg",
		});
		expect(parseQuickCommercePackAttributes("Cold Drink 750 ml")).toEqual({
			packSize: "750 ml",
			unitQty: 750,
			unit: "ml",
		});
		expect(parseQuickCommercePackAttributes("Eggs Pack of 12")).toEqual({
			packSize: "Pack of 12",
			unitQty: 12,
			unit: "pcs",
		});
	});

	it("normalizes rupee strings, numbers, and paise values safely", () => {
		expect(normalizePriceRupees("₹149")).toBe(149);
		expect(normalizePriceRupees("149.00")).toBe(149);
		expect(normalizePriceRupees(14900, "paise")).toBe(149);
		expect(normalizePriceRupees(0)).toBeNull();
		expect(normalizePriceRupees(-10)).toBeNull();
		expect(normalizePriceRupees("not-a-price")).toBeNull();
	});

	it("extracts non-PII pincode or coarse city locationKey and rejects street addresses", () => {
		document.body.innerHTML = `
			<header>
				<button data-testid="location">Deliver to 560034</button>
			</header>
		`;
		const pinKey = extractSafeLocationKey(document, ['[data-testid="location"]']);
		expect(pinKey).toBe("pin-560034");
		expect(LocationKeySchema.safeParse(pinKey).success).toBe(true);

		document.body.innerHTML = `
			<header>
				<button data-testid="location">Deliver to Bengaluru</button>
			</header>
		`;
		const cityKey = extractSafeLocationKey(document, ['[data-testid="location"]']);
		expect(cityKey).toBe("loc-bengaluru");
		expect(LocationKeySchema.safeParse(cityKey).success).toBe(true);

		document.body.innerHTML = `
			<header>
				<button data-testid="location">Flat 402, Sector 14, Gurugram</button>
			</header>
		`;
		expect(extractSafeLocationKey(document, ['[data-testid="location"]'])).toBeUndefined();

		document.body.innerHTML = `
			<header>
				<button data-testid="location">Shop by Category</button>
				<button data-testid="location">Login / Sign Up</button>
				<button data-testid="location">Select Location</button>
				<button data-testid="location">Deliver to</button>
			</header>
		`;
		expect(extractSafeLocationKey(document, ['[data-testid="location"]'])).toBeUndefined();
	});

	it("extracts scoped MRP from strike-through price block and ignores unrelated page prices", () => {
		document.body.innerHTML = `
			<main>
				<h1>Nandini Toned Fresh Milk</h1>
				<div class="price-box">
					<span data-daam-pdp-price="1">₹27</span>
					<del>₹32</del>
				</div>
				<div class="cross-sell">
					<span>Combo Pack</span>
					<span>₹354</span>
				</div>
			</main>
		`;
		const pdpWithStrike = extractQuickCommercePdpFallback(
			document,
			new URL("https://www.zepto.com/pn/nandini/pvid/abc123"),
			"zepto",
			"abc123",
		);
		expect(pdpWithStrike?.dealPrice).toBe(27);
		expect(pdpWithStrike?.mrp).toBe(32);

		// Without strike-through or MRP label, unrelated ₹354 must NOT become mrp
		document.body.innerHTML = `
			<main>
				<h1>Nandini Toned Fresh Milk</h1>
				<div class="price-box">
					<span data-daam-pdp-price="1">₹27</span>
				</div>
				<div class="cross-sell">
					<span>Combo Pack</span>
					<span>₹354</span>
				</div>
			</main>
		`;
		const pdpNoStrike = extractQuickCommercePdpFallback(
			document,
			new URL("https://www.zepto.com/pn/nandini/pvid/abc123"),
			"zepto",
			"abc123",
		);
		expect(pdpNoStrike?.dealPrice).toBe(27);
		expect(pdpNoStrike?.mrp).toBeUndefined();
	});
});
