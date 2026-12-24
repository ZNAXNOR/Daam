import { ProductPayloadSchema } from "@daam/contracts";
import { describe, expect, it } from "vitest";
import { NetmedsAdapter } from "../src/adapters/netmeds";
import { OrangeHealthAdapter } from "../src/adapters/orangeHealth";
import { PharmEasyAdapter, PharmEasyLabsAdapter } from "../src/adapters/pharmeasy";
import { Tata1mgAdapter, Tata1mgLabsAdapter } from "../src/adapters/tata1mg";
import { TruemedsAdapter, TruemedsLabsAdapter } from "../src/adapters/truemeds";

const BASE_EXCLUSIONS = {
	version: "1",
	schemaVersion: 1 as const,
	globalProtocols: ["chrome:"],
	domains: {},
};

describe("Wave 3 Pharma & Lab Test adapters (8 platforms)", () => {
	it("Tata1mgAdapter & Tata1mgLabsAdapter split pharma vs labs and parse catalog JSON", () => {
		const pharma = new Tata1mgAdapter();
		const labs = new Tata1mgLabsAdapter();

		expect(pharma.matchesUrl(new URL("https://www.1mg.com/drugs/dolo-650-12345"))).toBe(true);
		expect(pharma.matchesUrl(new URL("https://www.1mg.com/labs/full-body-12345"))).toBe(false);
		expect(labs.matchesUrl(new URL("https://www.1mg.com/labs/full-body-12345"))).toBe(true);

		const pharmaParsed = pharma.parseNetworkPayload({
			kind: "fetch",
			url: "https://www.1mg.com/drugs/dolo-650-12345",
			payload: {
				data: {
					skus: [
						{
							id: 12345,
							name: "Dolo 650 Tablet",
							discounted_price: 30,
							mrp: 35,
							short_composition: "Paracetamol (650mg)",
							pack_size_label: "strip of 15 tablets",
							available: true,
						},
					],
				},
			},
		});
		expect(pharmaParsed?.items?.[0]).toMatchObject({
			productId: "12345",
			dealPrice: 30,
			mrp: 35,
			attributes: {
				unitQty: 15,
				unit: "tabs",
				saltComposition: "Paracetamol (650mg)",
				subStore: "rx",
			},
		});

		const labsParsed = labs.parseNetworkPayload({
			kind: "fetch",
			url: "https://www.1mg.com/labs/api/packages",
			payload: {
				packages: [
					{
						id: "pkg-99",
						name: "Comprehensive Gold Full Body Checkup",
						offer_price: 1999,
						mrp: 3999,
						tests_count: 89,
						report_time: "Reports in 24 hours",
					},
				],
			},
		});
		expect(labsParsed?.items?.[0]).toMatchObject({
			productId: "pkg-99",
			dealPrice: 1999,
			attributes: {
				parameterCount: 89,
				reportHours: 24,
				labPartner: "Tata 1mg Labs",
				subStore: "labs",
			},
		});
		expect(pharma.isExcluded(new URL("https://www.1mg.com/prescriptions"), BASE_EXCLUSIONS)).toBe(true);
	});

	it("PharmEasyAdapter & PharmEasyLabsAdapter split pharma vs diagnostics and parse JSON", () => {
		const pharma = new PharmEasyAdapter();
		const labs = new PharmEasyLabsAdapter();

		expect(pharma.matchesUrl(new URL("https://pharmeasy.in/online-medicine-order/dolo-1234"))).toBe(true);
		expect(labs.matchesUrl(new URL("https://pharmeasy.in/diagnostics/packages/cbc-5555"))).toBe(true);

		const parsed = labs.parseNetworkPayload({
			kind: "fetch",
			url: "https://pharmeasy.in/api/diagnostics/packages",
			payload: {
				items: [
					{
						productId: 5555,
						name: "Thyroid Total Profile",
						salePriceDecimal: 499,
						mrpDecimal: 999,
						testCount: 15,
						reportTurnaroundTime: "Reports in 12 hours",
					},
				],
			},
		});
		expect(parsed?.items?.[0]).toMatchObject({
			productId: "5555",
			dealPrice: 499,
			attributes: {
				parameterCount: 15,
				reportHours: 12,
				labPartner: "PharmEasy Labs",
			},
		});
		expect(labs.isExcluded(new URL("https://pharmeasy.in/my-reports"), BASE_EXCLUSIONS)).toBe(true);
	});

	it("TruemedsAdapter & TruemedsLabsAdapter split pharma vs lab-tests and parse JSON", () => {
		const pharma = new TruemedsAdapter();
		const labs = new TruemedsLabsAdapter();

		expect(pharma.matchesUrl(new URL("https://www.truemeds.in/medicine/paracetamol-TM01"))).toBe(true);
		expect(labs.matchesUrl(new URL("https://www.truemeds.in/lab-tests/cbc-LAB01"))).toBe(true);

		const parsed = pharma.parseNetworkPayload({
			kind: "fetch",
			url: "https://www.truemeds.in/medicine/paracetamol-TM01",
			payload: {
				products: [
					{
						productCode: "TM01",
						skuName: "Telma 40 Tablet",
						sellingPrice: 185,
						mrp: 220,
						composition: "Telmisartan (40mg)",
						packSize: "strip of 15 tablets",
					},
				],
			},
		});
		expect(parsed?.items?.[0]).toMatchObject({
			productId: "TM01",
			dealPrice: 185,
			attributes: {
				saltComposition: "Telmisartan (40mg)",
				unitQty: 15,
				unit: "tabs",
				subStore: "rx",
			},
		});
		expect(pharma.isExcluded(new URL("https://www.truemeds.in/consult"), BASE_EXCLUSIONS)).toBe(true);
	});

	it("NetmedsAdapter parses non-prescription catalog and blocks /prescriptions", () => {
		const adapter = new NetmedsAdapter();
		expect(adapter.isExcluded(new URL("https://www.netmeds.com/prescriptions"), BASE_EXCLUSIONS)).toBe(true);
		expect(adapter.isExcluded(new URL("https://www.netmeds.com/non-prescriptions/volini-1001"), BASE_EXCLUSIONS)).toBe(false);

		const parsed = adapter.parseNetworkPayload({
			kind: "fetch",
			url: "https://www.netmeds.com/ext/search",
			payload: {
				hits: [
					{
						sku: "NM1001",
						display_name: "Volini Pain Relief Gel",
						final_price: 120,
						mrp: 140,
						pack_size: "tube of 30 g",
					},
				],
			},
		});
		expect(parsed?.items?.[0]).toMatchObject({
			productId: "NM1001",
			dealPrice: 120,
			attributes: { packSize: "30 g", unitQty: 30, unit: "g", subStore: "otc" },
		});
	});

	it("OrangeHealthAdapter parses lab packages with 6h turnaround and ld+json PDP", () => {
		const adapter = new OrangeHealthAdapter();
		expect(adapter.isExcluded(new URL("https://www.orangehealth.in/bookings"), BASE_EXCLUSIONS)).toBe(true);

		const parsed = adapter.parseNetworkPayload({
			kind: "fetch",
			url: "https://www.orangehealth.in/api/v1/packages",
			payload: {
				packages: [
					{
						id: "oh-501",
						name: "Orange Health Essential Checkup",
						offer_price: 1499,
						mrp: 2999,
						parameter_count: 72,
						tat: "Reports in 6 hrs",
					},
				],
			},
		});
		expect(parsed?.items?.[0]).toMatchObject({
			productId: "oh-501",
			dealPrice: 1499,
			attributes: {
				parameterCount: 72,
				reportHours: 6,
				labPartner: "Orange Health Labs",
				subStore: "labs",
			},
		});

		document.body.innerHTML = `
			<script type="application/ld+json">
				{ "@type": "Product", "name": "Vitamin D Total Test", "offers": { "@type": "Offer", "price": "799", "priceCurrency": "INR" } }
			</script>
		`;
		const happyDom = (window as unknown as { happyDOM?: { setURL: (url: string) => void } })
			.happyDOM;
		happyDom?.setURL("https://www.orangehealth.in/tests/vitamin-d-799");
		const pdp = adapter.extractPdp(document);
		expect(pdp).not.toBeNull();
		expect(pdp?.platform).toBe("orange_health");
		expect(ProductPayloadSchema.safeParse(pdp).success).toBe(true);
	});
});
