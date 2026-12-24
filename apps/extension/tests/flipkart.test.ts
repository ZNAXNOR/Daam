import { LocationKeySchema, ProductPayloadSchema } from "@daam/contracts";
import { describe, expect, it } from "vitest";
import {
	FlipkartAdapter,
	FlipkartMinutesAdapter,
} from "../src/adapters/flipkart";
import {
	extractFlipkartPdp,
	findFlipkartCardElements,
	getFlipkartLocationKey,
	isFlipkartMinutesUrl,
	parseFlipkartPageData,
} from "../src/extractors/flipkartData";

describe("Flipkart & Flipkart Minutes extractors", () => {
	it("routes standard Flipkart vs Flipkart Minutes URLs", () => {
		expect(
			isFlipkartMinutesUrl(new URL("https://www.flipkart.com/search?q=milk")),
		).toBe(false);
		expect(
			isFlipkartMinutesUrl(
				new URL("https://www.flipkart.com/search?q=milk&marketplace=HYPERLOCAL"),
			),
		).toBe(true);
		expect(
			isFlipkartMinutesUrl(
				new URL("https://www.flipkart.com/flipkart-minutes-store"),
			),
		).toBe(true);
		expect(
			isFlipkartMinutesUrl(
				new URL("https://www.flipkart.com/hyperlocal-grocery/pr?sid=abc"),
			),
		).toBe(true);
	});

	it("parses pageDataV4 PRODUCT_SUMMARY slots, deduplicates by pid, resolves image templates, and parses pack size", () => {
		const initialState = {
			pageDataV4: {
				page: {
					data: {
						"100": [
							{
								widget: {
									type: "PRODUCT_SUMMARY",
									data: {
										products: [
											{
												productInfo: {
													value: {
														id: "GRCY123456",
														titles: {
															title: "Amul Taaza Toned Milk 500 ml",
															superTitle: "Amul",
														},
														pricing: {
															finalPrice: { decimalValue: 28 },
															mrp: { decimalValue: 30 },
														},
														availability: { displayState: "IN_STOCK" },
														media: {
															images: [
																{
																	url: "https://rukminim2.flixcart.com/image/{@width}/{@height}/milk.jpeg?q={@quality}",
																},
															],
														},
														rating: { average: 4.5, reviewCount: 1200 },
													},
												},
											},
											{
												// Promoted duplicate of same pid should be skipped
												productInfo: {
													value: {
														id: "GRCY123456",
														titles: { title: "Amul Taaza Toned Milk 500 ml" },
														pricing: { finalPrice: { decimalValue: 29 } },
													},
												},
											},
										],
									},
								},
							},
						],
					},
				},
			},
		};

		const parsed = parseFlipkartPageData(initialState, {
			platform: "flipkart_minutes",
			url: new URL("https://www.flipkart.com/search?q=milk&marketplace=HYPERLOCAL"),
		});

		expect(parsed).not.toBeNull();
		expect(parsed?.items).toHaveLength(1);
		expect(parsed?.items[0]).toMatchObject({
			productId: "GRCY123456",
			title: "Amul Taaza Toned Milk 500 ml",
			dealPrice: 28,
			mrp: 30,
			brand: "Amul",
			inStock: true,
			imageUrl: "https://rukminim2.flixcart.com/image/416/416/milk.jpeg?q=70",
			attributes: {
				packSize: "500 ml",
				unitQty: 500,
				unit: "ml",
			},
		});
	});

	it("parses /api/4/page/fetch RESPONSE.slots JSON", () => {
		const apiResponse = {
			RESPONSE: {
				slots: [
					{
						widget: {
							type: "HYPERLOCAL_PRODUCT",
							data: {
								products: [
									{
										value: {
											id: "ATTA999",
											titles: { title: "Aashirvaad Shudh Chakki Atta 1 kg" },
											pricing: {
												prices: [
													{ priceType: "FSP", decimalValue: 62 },
													{ priceType: "MRP", decimalValue: 70 },
												],
											},
											availability: { displayState: "OUT_OF_STOCK" },
										},
									},
								],
							},
						},
					},
				],
			},
		};

		const parsed = parseFlipkartPageData(apiResponse, {
			platform: "flipkart_minutes",
			url: new URL("https://www.flipkart.com/api/4/page/fetch"),
		});

		expect(parsed?.items).toHaveLength(1);
		expect(parsed?.items[0]).toMatchObject({
			productId: "ATTA999",
			dealPrice: 62,
			mrp: 70,
			inStock: false,
			attributes: {
				packSize: "1 kg",
				unitQty: 1,
				unit: "kg",
			},
		});
	});

	it("extracts Flipkart PDP via ld+json + URL pid and structural DOM fallback", () => {
		document.body.innerHTML = `
			<script type="application/ld+json">
				{
					"@context": "https://schema.org",
					"@type": "Product",
					"name": "Nothing Phone (2a) 5G (Black, 128 GB)",
					"brand": { "@type": "Brand", "name": "Nothing" },
					"offers": {
						"@type": "Offer",
						"priceCurrency": "INR",
						"price": "23999",
						"availability": "https://schema.org/InStock"
					}
				}
			</script>
			<h1>Nothing Phone (2a) 5G (Black, 128 GB)</h1>
		`;

		const url = new URL(
			"https://www.flipkart.com/nothing-phone-2a/p/itm123456?pid=MOBGZ888",
		);
		const pdp = extractFlipkartPdp(document, url, "flipkart");

		expect(pdp).not.toBeNull();
		expect(pdp?.productId).toBe("MOBGZ888");
		expect(pdp?.dealPrice).toBe(23999);
		expect(pdp?.extractionMethod).toBe("ld_json");
		expect(ProductPayloadSchema.safeParse(pdp).success).toBe(true);

		// Structural DOM fallback when ld+json is absent
		document.body.innerHTML = `
			<div id="container">
				<div>
					<h1>Tata Sampann Unpolished Toor Dal 1 kg</h1>
					<div>₹175</div>
					<div>₹210</div>
				</div>
			</div>
		`;
		const domPdp = extractFlipkartPdp(
			document,
			new URL("https://www.flipkart.com/tata-dal/p/itm987654?pid=DAL1KG"),
			"flipkart_minutes",
		);
		expect(domPdp).not.toBeNull();
		expect(domPdp?.dealPrice).toBe(175);
		expect(domPdp?.mrp).toBe(210);
		expect(domPdp?.extractionMethod).toBe("dom_selector");
		expect(ProductPayloadSchema.safeParse(domPdp).success).toBe(true);
	});

	it("discovers [data-id] Search cards, marks price anchor, and extracts LocationKeySchema-valid pincode", () => {
		document.body.innerHTML = `
			<header>
				<button data-testid="pincode-btn">Deliver to 560001</button>
			</header>
			<div id="search-results">
				<div data-id="MOB111">
					<a href="/phone-x/p/itm111?pid=MOB111" title="Phone X">
						<img src="https://rukminim2.flixcart.com/image/200/200/phone.jpg" />
					</a>
					<div><span>₹14,999</span></div>
				</div>
			</div>
		`;

		const locationKey = getFlipkartLocationKey(document);
		expect(locationKey).toBe("pin-560001");
		expect(LocationKeySchema.safeParse(locationKey).success).toBe(true);

		const cards = findFlipkartCardElements(document, new Set());
		expect(cards).toHaveLength(1);

		const adapter = new FlipkartMinutesAdapter();
		const item = adapter.extractSearchCard(cards[0]!);
		expect(item).toMatchObject({
			productId: "MOB111",
			title: "Phone X",
			dealPrice: 14999,
		});
		expect(cards[0]!.querySelector('[data-daam-price="1"]')?.textContent).toBe("₹14,999");
	});

	it("enforces privacy exclusions on Flipkart and Flipkart Minutes adapters", () => {
		const flipkart = new FlipkartAdapter();
		const minutes = new FlipkartMinutesAdapter();
		const exclusions = {
			version: "1",
			schemaVersion: 1 as const,
			globalProtocols: ["chrome:"],
			domains: {},
		};

		expect(flipkart.isExcluded(new URL("https://www.flipkart.com/viewcart"), exclusions)).toBe(true);
		expect(flipkart.isExcluded(new URL("https://www.flipkart.com/checkout/init"), exclusions)).toBe(true);
		expect(flipkart.isExcluded(new URL("https://www.flipkart.com/account/orders"), exclusions)).toBe(true);
		expect(flipkart.isExcluded(new URL("https://www.flipkart.com/plus"), exclusions)).toBe(true);
		expect(flipkart.isExcluded(new URL("https://www.flipkart.com/plus-size-shirt/p/itm123"), exclusions)).toBe(false);
		expect(minutes.isExcluded(new URL("https://www.flipkart.com/login"), exclusions)).toBe(true);
		expect(minutes.isExcluded(new URL("https://www.flipkart.com/pay"), exclusions)).toBe(true);
		expect(
			minutes.isExcluded(
				new URL("https://www.flipkart.com/search?q=milk&marketplace=HYPERLOCAL"),
				exclusions,
			),
		).toBe(false);
	});

	it("classifies storefront/category pages as listing and handles NBSP/decimal PDP prices", () => {
		const flipkart = new FlipkartAdapter();
		const minutes = new FlipkartMinutesAdapter();

		expect(
			flipkart.classifyPage(new URL("https://www.flipkart.com/mobiles-store"), document),
		).toBe("listing");
		expect(
			minutes.classifyPage(
				new URL("https://www.flipkart.com/flipkart-minutes-store?marketplace=HYPERLOCAL"),
				document,
			),
		).toBe("listing");
		expect(flipkart.getPdpChipAnchorSelectors()).toEqual([
			"[data-daam-pdp-price='1']",
			"h1",
			"#container",
			"main",
		]);

		document.body.innerHTML = `
			<div id="container">
				<h1>boAt Airdopes 141</h1>
				<div><span>₹</span><span>\u00A01,499.00</span></div>
				<div>₹\u00A04,490.00</div>
			</div>
		`;
		const pdp = extractFlipkartPdp(
			document,
			new URL("https://www.flipkart.com/boat-airdopes/p/itm123?pid=ACC123"),
			"flipkart",
		);
		expect(pdp).not.toBeNull();
		expect(pdp?.dealPrice).toBe(1499);
		expect(pdp?.mrp).toBe(4490);
		expect(document.querySelector('[data-daam-pdp-price="1"]')).not.toBeNull();
	});

	it("prefers mypin from localStorage, extracts safe city loc- without street PII, and ignores footer pincodes", () => {
		window.localStorage.removeItem("mypin");
		document.body.innerHTML = `
			<header>
				<span>Flipkart</span>
				<button aria-label="Deliver to">B-3 Type, Building no. 01, Sector 15, Vashi, Navi Mumbai, Maharashtra</button>
			</header>
			<footer>
				<span>Registered Office: Bengaluru 560103</span>
			</footer>
		`;

		const cityKey = getFlipkartLocationKey(document);
		expect(cityKey).toBe("loc-navi-mumbai");
		expect(LocationKeySchema.safeParse(cityKey).success).toBe(true);

		window.localStorage.setItem("mypin", "400703");
		try {
			const pinKey = getFlipkartLocationKey(document);
			expect(pinKey).toBe("pin-400703");
			expect(LocationKeySchema.safeParse(pinKey).success).toBe(true);
		} finally {
			window.localStorage.removeItem("mypin");
		}
	});

	it("ignores carousel prices before h1 when tagging [data-daam-pdp-price='1']", () => {
		document.body.innerHTML = `
			<div id="container">
				<div>
					<div><span>₹249</span></div>
					<h1>Arctic Fox Pureview Mouse</h1>
					<div><span>₹599</span></div>
					<div><span>₹999</span></div>
				</div>
			</div>
		`;
		const pdp = extractFlipkartPdp(
			document,
			new URL("https://www.flipkart.com/arctic-fox/p/itmd28f?pid=ACCGVUZ"),
			"flipkart",
		);
		expect(pdp?.dealPrice).toBe(599);
		expect(pdp?.mrp).toBe(999);
		expect(document.querySelector('[data-daam-pdp-price="1"]')?.textContent).toBe("₹599");
	});
});
