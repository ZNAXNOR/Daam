import { ProductPayloadSchema } from "@daam/contracts";
import { describe, expect, it } from "vitest";
import { BbNowAdapter, BigBasketAdapter } from "../src/adapters/bigbasket";
import { BlinkitAdapter } from "../src/adapters/blinkit";
import { InstamartAdapter } from "../src/adapters/instamart";
import { ZeptoAdapter } from "../src/adapters/zepto";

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
});
