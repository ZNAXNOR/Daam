import { ProductPayloadSchema } from "@daam/contracts";
import { describe, expect, it } from "vitest";
import { BbNowAdapter, BigBasketAdapter } from "../src/adapters/bigbasket";
import { BlinkitAdapter } from "../src/adapters/blinkit";
import { InstamartAdapter } from "../src/adapters/instamart";
import { ZeptoAdapter } from "../src/adapters/zepto";
import { mountChipHost } from "../src/harvesting/marketplaceRuntime";

const BASE_EXCLUSIONS = {
	version: "1",
	schemaVersion: 1 as const,
	globalProtocols: ["chrome:"],
	domains: {},
};

describe("Wave 2 Quick Commerce adapters", () => {
	it("ZeptoAdapter parses paise catalog JSON, ld+json PDP, card fallback, and blocks /checkout", () => {
		const adapter = new ZeptoAdapter();
		const parsed = adapter.parseNetworkPayload({
			kind: "fetch",
			url: "https://www.zeptonow.com/api/v3/search",
			payload: {
				products: [
					{
						id: "var-zepto-1",
						sellingPrice: 5400,
						mrp: 6000,
						availableQuantity: 4,
						product: { name: "Amul Butter", brand: "Amul" },
						productVariant: {
							id: "var-zepto-1",
							formattedPacksize: "100 g",
							images: [{ url: "https://cdn.zeptonow.com/butter.jpg" }],
						},
					},
				],
			},
		});
		expect(parsed?.items).toHaveLength(1);
		expect(parsed?.items?.[0]).toMatchObject({
			productId: "var-zepto-1",
			dealPrice: 54,
			mrp: 60,
			inStock: true,
			attributes: { packSize: "100 g", unitQty: 100, unit: "g" },
		});

		document.body.innerHTML = `
			<script type="application/ld+json">
				{ "@type": "Product", "name": "Amul Butter 100 g", "offers": { "@type": "Offer", "price": "54", "priceCurrency": "INR" } }
			</script>
		`;
		const happyDom = (window as unknown as { happyDOM?: { setURL: (url: string) => void } })
			.happyDOM;
		happyDom?.setURL("https://www.zeptonow.com/pn/amul-butter/pvid/var-zepto-1");
		const pdp = adapter.extractPdp(document);
		expect(pdp).not.toBeNull();
		expect(ProductPayloadSchema.safeParse(pdp).success).toBe(true);

		expect(
			adapter.isExcluded(new URL("https://www.zeptonow.com/checkout"), BASE_EXCLUSIONS),
		).toBe(true);
	});

	it("InstamartAdapter parses catalog JSON and strictly excludes non-/instamart Swiggy routes", () => {
		const adapter = new InstamartAdapter();
		expect(
			adapter.isExcluded(new URL("https://www.swiggy.com/restaurants"), BASE_EXCLUSIONS),
		).toBe(true);
		expect(
			adapter.isExcluded(new URL("https://www.swiggy.com/dineout"), BASE_EXCLUSIONS),
		).toBe(true);
		expect(
			adapter.isExcluded(new URL("https://www.swiggy.com/instamart/search?q=milk"), BASE_EXCLUSIONS),
		).toBe(false);

		const parsed = adapter.parseNetworkPayload({
			kind: "fetch",
			url: "https://www.swiggy.com/api/instamart/search",
			payload: {
				data: {
					widgets: [
						{
							variations: [
								{
									id: "INSTA123",
									display_name: "Nandini GoodLife Milk",
									quantity: "500 ml",
									in_stock: true,
									price: { offer_price: { units: 32 }, mrp: { units: 35 } },
									images: ["https://media-assets.swiggy.com/milk.png"],
								},
							],
						},
					],
				},
			},
		});
		expect(parsed?.items).toHaveLength(1);
		expect(parsed?.items?.[0]).toMatchObject({
			productId: "INSTA123",
			dealPrice: 32,
			mrp: 35,
			inStock: true,
			attributes: { packSize: "500 ml", unitQty: 500, unit: "ml" },
		});
	});

	it("BlinkitAdapter parses /v1/layout/ snippet JSON, card fallback, and blocks /cart", () => {
		const adapter = new BlinkitAdapter();
		const parsed = adapter.parseNetworkPayload({
			kind: "fetch",
			url: "https://blinkit.com/v1/layout/search",
			payload: {
				snippets: [
					{
						data: {
							identity: { id: "BLINK77" },
							name: { text: "Tata Salt" },
							variant: { text: "1 kg" },
							normal_price: { text: "₹28" },
							mrp: { text: "₹30" },
							is_sold_out: false,
							image: { url: "https://cdn.grofers.com/salt.jpg" },
						},
					},
				],
			},
		});
		expect(parsed?.items).toHaveLength(1);
		expect(parsed?.items?.[0]).toMatchObject({
			productId: "BLINK77",
			title: "Tata Salt",
			dealPrice: 28,
			mrp: 30,
			inStock: true,
			attributes: { packSize: "1 kg", unitQty: 1, unit: "kg" },
		});
		expect(
			adapter.isExcluded(new URL("https://blinkit.com/cart"), BASE_EXCLUSIONS),
		).toBe(true);
	});

	it("BigBasketAdapter and BbNowAdapter parse catalog JSON and tag bbnow subStore", () => {
		const bb = new BigBasketAdapter();
		const bbnow = new BbNowAdapter();

		expect(bb.matchesUrl(new URL("https://www.bigbasket.com/ps/?q=rice"))).toBe(true);
		expect(bb.matchesUrl(new URL("https://www.bigbasket.com/bbnow/"))).toBe(false);
		expect(bbnow.matchesUrl(new URL("https://www.bigbasket.com/bbnow/"))).toBe(true);

		const parsed = bbnow.parseNetworkPayload({
			kind: "fetch",
			url: "https://www.bigbasket.com/listing-svc/v2/products",
			payload: {
				products: [
					{
						id: 40123456,
						desc: "India Gate Basmati Rice",
						w: "5 kg",
						brand: { name: "India Gate" },
						pricing: { discount: { prim_price: { sp: "549" }, mrp: "699" } },
						availability: { avail_status: "001" },
						images: [{ m: "https://www.bigbasket.com/media/rice.jpg" }],
					},
				],
			},
		});
		expect(parsed?.items).toHaveLength(1);
		expect(parsed?.items?.[0]).toMatchObject({
			productId: "40123456",
			dealPrice: 549,
			mrp: 699,
			inStock: true,
			attributes: { packSize: "5 kg", unitQty: 5, unit: "kg", subStore: "bbnow" },
		});
		expect(
			bb.isExcluded(new URL("https://www.bigbasket.com/basket/"), BASE_EXCLUSIONS),
		).toBe(true);
	});

	it("BlinkitAdapter extracts id-only [data-pf='reset'] cards and no-h1 PDPs with [data-daam-pdp-price='1']", () => {
		const adapter = new BlinkitAdapter();
		document.body.innerHTML = `
			<div id="19512" role="button" data-pf="reset">
				<img alt="Amul Taaza Toned Milk" src="https://cdn.grofers.com/milk.png" />
				<div>500 ml</div>
				<div>₹31</div>
			</div>
		`;
		const card = document.getElementById("19512")!;
		expect(adapter.extractCardProductId(card)).toBe("19512");
		const cardItem = adapter.extractSearchCard(card);
		expect(cardItem).toMatchObject({
			productId: "19512",
			title: "Amul Taaza Toned Milk",
			dealPrice: 31,
		});
		expect(card.querySelector('[data-daam-price="1"]')?.textContent).toBe("₹31");

		const happyDom = (window as unknown as { happyDOM?: { setURL: (url: string) => void } })
			.happyDOM;
		happyDom?.setURL("https://blinkit.com/prn/amul-taaza-toned-milk/prid/19512");
		document.title = "Amul Taaza Toned Milk | Blinkit";
		document.body.innerHTML = `
			<main>
				<div class="tw-text-300 tw-font-extrabold tw-text-left">₹31</div>
			</main>
		`;
		const pdp = adapter.extractPdp(document);
		expect(pdp).toMatchObject({
			platform: "blinkit",
			productId: "19512",
			title: "Amul Taaza Toned Milk",
			dealPrice: 31,
		});
		expect(document.querySelector('[data-daam-pdp-price="1"]')).not.toBeNull();
	});

	it("ZeptoAdapter parses search-federator-service superSaverSellingPrice in paise", () => {
		const adapter = new ZeptoAdapter();
		const parsed = adapter.parseNetworkPayload({
			kind: "fetch",
			url: "https://bff-gateway.zepto.com/search-federator-service/api/v1/search?query=milk",
			payload: {
				items: [
					{
						superSaverSellingPrice: 2700,
						pricingData: { pricingEntityPrices: [{ discountedSellingPrice: 2700 }] },
						product: { name: "Nandini Toned Fresh Milk", brand: "Nandini" },
						productVariant: {
							id: "25eb526c-9c26-48cd-95a3-8e4058910f8a",
							mrp: 3200,
							formattedPacksize: "500 ml",
						},
					},
				],
			},
		});
		expect(parsed?.items?.[0]).toMatchObject({
			productId: "25eb526c-9c26-48cd-95a3-8e4058910f8a",
			dealPrice: 27,
			mrp: 32,
			attributes: { packSize: "500 ml", unitQty: 500, unit: "ml" },
		});
	});

	it("InstamartAdapter handles item-collection-card-full and /v2/.../widgets PDP payload", () => {
		const adapter = new InstamartAdapter();
		document.body.innerHTML = `
			<div data-testid="item-collection-card-full" data-item-id="87N4BVOHZ1">
				<img alt="Gokul Full Cream Milk 500 ml" src="https://media-assets.swiggy.com/gokul.png" />
				<span>₹36</span>
			</div>
		`;
		const card = document.querySelector('[data-testid="item-collection-card-full"]')!;
		expect(adapter.extractCardProductId(card)).toBe("87N4BVOHZ1");
		const cardItem = adapter.extractSearchCard(card);
		expect(cardItem).toMatchObject({ productId: "87N4BVOHZ1", dealPrice: 36 });
		expect(card.querySelector('[data-daam-price="1"]')?.textContent).toBe("₹36");

		const parsedPdp = adapter.parseNetworkPayload({
			kind: "fetch",
			url: "https://www.swiggy.com/api/instamart/item/v2/87N4BVOHZ1/widgets?storeId=1405053",
			payload: {
				data: {
					widgets: [
						{
							variations: [
								{
									id: "87N4BVOHZ1",
									display_name: "Gokul Full Cream Milk",
									quantity: "500 ml",
									in_stock: true,
									price: { offer_price: { units: 36 }, mrp: { units: 38 } },
								},
							],
						},
					],
				},
			},
		});
		expect(parsedPdp?.pdp).toMatchObject({
			platform: "instamart",
			productId: "87N4BVOHZ1",
			dealPrice: 36,
			mrp: 38,
		});
	});

	it("BigBasketAdapter walks up from a[href*='/pd/'] to mark card wrapper [data-daam-price='1']", () => {
		const adapter = new BigBasketAdapter();
		document.body.innerHTML = `
			<div class="grid">
				<div class="bb-card">
					<a href="/pd/40149832/nandini-pasteurised-toned-milk-500-ml-pouch/">
						<img alt="Nandini Pasteurised Toned Milk 500 ml" src="https://www.bigbasket.com/milk.jpg" />
					</a>
					<div class="price-box"><span>₹27</span></div>
				</div>
				<div class="bb-card">
					<a href="/pd/40149833/amul-milk-500-ml/">Amul Milk</a>
					<div class="price-box"><span>₹28</span></div>
				</div>
			</div>
		`;
		const firstLink = document.querySelector('a[href*="/pd/40149832"]')!;
		const item = adapter.extractSearchCard(firstLink);
		expect(item).toMatchObject({
			productId: "40149832",
			dealPrice: 27,
		});
		const firstCard = firstLink.closest(".bb-card")!;
		expect(firstCard.querySelector('[data-daam-price="1"]')?.textContent).toBe("₹27");
	});

	it("InstamartAdapter handles split parent card with ::before rupee price and PDP item-offer-price", () => {
		const adapter = new InstamartAdapter();
		adapter.parseNetworkPayload({
			kind: "fetch",
			url: "https://www.swiggy.com/api/instamart/search/v2?query=milk",
			payload: {
				data: {
					widgets: [
						{
							variations: [
								{
									id: "UQ4LCFSOBS",
									display_name: "Amul Taaza Milky Milk",
									quantity: "500 ml",
									in_stock: true,
									price: { offer_price: { units: 31 }, mrp: { units: 32 } },
								},
							],
						},
					],
				},
			},
		});

		document.body.innerHTML = `
			<div class="_3Rr1X">
				<div data-testid="item-collection-card-full">
					<img alt="Amul Taaza Milky Milk" src="https://media-assets.swiggy.com/amul.png" />
					<div>Amul Taaza Milky Milk</div>
				</div>
				<div class="_3dcA8">
					<div class="_30iun"><div>500 ml</div></div>
					<div class="_2enD-"><div class="_2jn41">31</div></div>
				</div>
			</div>
		`;
		const innerCard = document.querySelector('[data-testid="item-collection-card-full"]')!;
		expect(adapter.extractCardProductId(innerCard)).toBe("UQ4LCFSOBS");
		const cardItem = adapter.extractSearchCard(innerCard);
		expect(cardItem).toMatchObject({ productId: "UQ4LCFSOBS", dealPrice: 31 });
		expect(document.querySelector('[data-daam-price="1"]')?.textContent).toBe("31");

		const happyDom = (window as unknown as { happyDOM?: { setURL: (url: string) => void } })
			.happyDOM;
		happyDom?.setURL("https://www.swiggy.com/instamart/item/UQ4LCFSOBS");
		document.body.innerHTML = `
			<main>
				<h1>Gokul Cow Milk</h1>
				<div data-testid="item-collection-pdp-price-details">
					<div aria-hidden="true" data-testid="itemMRPPrice">
						<div aria-label="32" data-testid="item-offer-price">32</div>
					</div>
				</div>
			</main>
		`;
		const pdp = adapter.extractPdp(document);
		expect(pdp).toMatchObject({
			platform: "instamart",
			productId: "UQ4LCFSOBS",
			title: "Gokul Cow Milk",
			dealPrice: 32,
		});
		expect(document.querySelector('[data-daam-pdp-price="1"]')?.textContent).toBe("32");
	});

	it("mountChipHost escapes horizontal flex rows for non-Amazon adapters and preserves Amazon insertBefore", () => {
		document.body.innerHTML = `
			<main>
				<div class="col-container" style="display: block">
					<div class="flex-row" style="display: flex; flex-direction: row">
						<div data-daam-pdp-price="1">₹31</div>
					</div>
				</div>
			</main>
		`;
		const priceEl = document.querySelector('[data-daam-pdp-price="1"]')!;
		const flexRow = document.querySelector(".flex-row")!;
		const host = document.createElement("div");
		host.id = "daam-chip-host";

		mountChipHost(priceEl, host, "blinkit");
		expect(flexRow.nextElementSibling).toBe(host);

		// Amazon preserves insertBefore on anchor
		const amzHost = document.createElement("div");
		mountChipHost(priceEl, amzHost, "amazon_in");
		expect(priceEl.previousElementSibling).toBe(amzHost);
	});
});
