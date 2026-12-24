import { describe, expect, it } from "vitest";
import {
	BatchIngestRequestSchema,
	BatchVerdictsQuerySchema,
	BatchVerdictsResponseSchema,
	ProductAttributesSchema,
	ProductPayloadSchema,
	StorePlatformSchema,
	getVerticalForPlatform,
	normalizeRoutePattern,
} from "../src/index";

describe("StorePlatformSchema", () => {
	it("accepts supported platforms including upcoming marketplaces", () => {
		for (const platform of [
			"amazon_in",
			"flipkart",
			"flipkart_minutes",
			"snapdeal",
			"blinkit",
			"zepto",
			"instamart",
			"bigbasket",
			"bbnow",
			"tata_1mg",
			"tata_1mg_labs",
			"pharmeasy",
			"pharmeasy_labs",
			"truemeds",
			"netmeds",
			"orange_health",
		]) {
			expect(StorePlatformSchema.safeParse(platform).success).toBe(true);
		}
	});

	it("rejects unknown platforms", () => {
		expect(StorePlatformSchema.safeParse("unknown_store").success).toBe(false);
	});
});

describe("getVerticalForPlatform", () => {
	it("maps every platform to its expected vertical", () => {
		expect(getVerticalForPlatform("amazon_in")).toBe("ecommerce");
		expect(getVerticalForPlatform("flipkart")).toBe("ecommerce");
		expect(getVerticalForPlatform("zepto")).toBe("quick_commerce");
		expect(getVerticalForPlatform("blinkit")).toBe("quick_commerce");
		expect(getVerticalForPlatform("flipkart_minutes")).toBe("quick_commerce");
		expect(getVerticalForPlatform("tata_1mg")).toBe("pharma");
		expect(getVerticalForPlatform("pharmeasy")).toBe("pharma");
		expect(getVerticalForPlatform("tata_1mg_labs")).toBe("lab_test");
		expect(getVerticalForPlatform("orange_health")).toBe("lab_test");
	});
});

describe("ProductAttributesSchema", () => {
	it("accepts valid bounded vertical attributes", () => {
		expect(
			ProductAttributesSchema.safeParse({
				packSize: "500 g",
				unitQty: 500,
				unit: "g",
				saltComposition: "Paracetamol (650mg)",
				parameterCount: 72,
				reportHours: 12,
				labPartner: "Thyrocare",
				subStore: "minutes",
			}).success,
		).toBe(true);
	});

	it("rejects unknown keys via .strict() and invalid bounds/units", () => {
		expect(
			ProductAttributesSchema.safeParse({
				packSize: "500 g",
				unknownKey: "nope",
			}).success,
		).toBe(false);
		expect(
			ProductAttributesSchema.safeParse({
				packSize: "x".repeat(65),
			}).success,
		).toBe(false);
		expect(
			ProductAttributesSchema.safeParse({
				unitQty: 100_001,
				unit: "g",
			}).success,
		).toBe(false);
		expect(
			ProductAttributesSchema.safeParse({
				unit: "tons",
			}).success,
		).toBe(false);
	});
});

describe("ProductPayloadSchema", () => {
	const validPayload = {
		platform: "amazon_in" as const,
		productId: "B08N5WRWNW",
		title: "Wireless Mouse",
		dealPrice: 999,
		mrp: 1499,
		currency: "INR",
		inStock: true,
		extractionMethod: "dom_selector" as const,
		timestamp: 1_700_000_000_000,
	};

	it("accepts a valid payload and optional coarse locationKey", () => {
		expect(ProductPayloadSchema.safeParse(validPayload).success).toBe(true);
		expect(
			ProductPayloadSchema.safeParse({ ...validPayload, locationKey: "in-400703" }).success,
		).toBe(true);
		expect(
			ProductPayloadSchema.safeParse({ ...validPayload, locationKey: "mumbai" }).success,
		).toBe(true);
	});

	it("enforces positive integer prices and valid price/coupon relationships", () => {
		expect(
			ProductPayloadSchema.safeParse({ ...validPayload, dealPrice: 999.5 }).success,
		).toBe(false);
		expect(
			ProductPayloadSchema.safeParse({ ...validPayload, dealPrice: 0 }).success,
		).toBe(false);
		expect(
			ProductPayloadSchema.safeParse({ ...validPayload, dealPrice: 1600, mrp: 1499 })
				.success,
		).toBe(false);
		expect(
			ProductPayloadSchema.safeParse({ ...validPayload, couponDiscount: 1200 }).success,
		).toBe(false);
	});

	it("rejects non-coarse or malformed locationKey values", () => {
		expect(
			ProductPayloadSchema.safeParse({ ...validPayload, locationKey: "123 Main St" })
				.success,
		).toBe(false);
		expect(
			ProductPayloadSchema.safeParse({ ...validPayload, locationKey: "a".repeat(33) })
				.success,
		).toBe(false);
	});
});

describe("BatchIngestRequestSchema", () => {
	const validItem = {
		productId: "B08N5WRWNW",
		title: "Wireless Mouse",
		dealPrice: 999,
		currency: "INR",
		inStock: true,
		timestamp: 1_700_000_000_000,
		source: "search" as const,
	};

	const validTelemetry = {
		routePattern: "/s",
		uniqueAsins: 10,
		cardsMatched: 10,
		validItems: 9,
		selectorVersion: "2026.12.1",
	};

	it("accepts batch with items and optional telemetry", () => {
		expect(
			BatchIngestRequestSchema.safeParse({
				platform: "amazon_in",
				items: [validItem],
				telemetry: validTelemetry,
			}).success,
		).toBe(true);
	});

	it("accepts telemetry-only batch but rejects completely empty batch", () => {
		expect(
			BatchIngestRequestSchema.safeParse({
				platform: "amazon_in",
				items: [],
				telemetry: validTelemetry,
			}).success,
		).toBe(true);

		expect(
			BatchIngestRequestSchema.safeParse({
				platform: "amazon_in",
				items: [],
			}).success,
		).toBe(false);
	});
});

describe("normalizeRoutePattern", () => {
	it("normalizes Amazon routes to canonical patterns", () => {
		expect(normalizeRoutePattern("amazon_in", "/dp/B08N5WRWNW/ref=sr_1_1")).toBe("/dp");
		expect(normalizeRoutePattern("amazon_in", "/gp/product/B08N5WRWNW")).toBe("/dp");
		expect(normalizeRoutePattern("amazon_in", "/s?k=mouse")).toBe("/s");
		expect(normalizeRoutePattern("amazon_in", "/deals/great-indian-festival")).toBe("/deals");
		expect(normalizeRoutePattern("amazon_in", "/gp/bestsellers/electronics")).toBe(
			"/gp/bestsellers",
		);
	});

	it("normalizes generic platform routes and strips numeric/ASIN segments", () => {
		expect(normalizeRoutePattern("flipkart", "/product/123456")).toBe("/product/item");
		expect(normalizeRoutePattern("blinkit", "/")).toBe("/");
	});
});

describe("BatchVerdictsQuerySchema & BatchVerdictsResponseSchema", () => {
	it("parses, trims, and deduplicates 1-20 product IDs with optional locationKey", () => {
		const parsed = BatchVerdictsQuerySchema.safeParse({
			platform: "amazon_in",
			ids: " B08N5WRWNW , B09V3KXJPB, B08N5WRWNW , ",
			locationKey: "in-400703",
		});
		expect(parsed.success).toBe(true);
		if (parsed.success) {
			expect(parsed.data.ids).toEqual(["B08N5WRWNW", "B09V3KXJPB"]);
			expect(parsed.data.locationKey).toBe("in-400703");
		}
	});

	it("rejects empty ids, >20 unique ids, and invalid locationKey", () => {
		expect(
			BatchVerdictsQuerySchema.safeParse({
				platform: "amazon_in",
				ids: " , ",
			}).success,
		).toBe(false);

		const twentyOneIds = Array.from({ length: 21 }, (_, idx) => `B0000000${idx.toString().padStart(2, "0")}`).join(",");
		expect(
			BatchVerdictsQuerySchema.safeParse({
				platform: "amazon_in",
				ids: twentyOneIds,
			}).success,
		).toBe(false);

		expect(
			BatchVerdictsQuerySchema.safeParse({
				platform: "amazon_in",
				ids: "B08N5WRWNW",
				locationKey: "invalid space!",
			}).success,
		).toBe(false);
	});

	it("validates BatchVerdictsResponseSchema", () => {
		expect(
			BatchVerdictsResponseSchema.safeParse({
				verdicts: {
					B08N5WRWNW: {
						code: "true_deal",
						tone: "positive",
						label: "True Deal",
						medianPrice: 1499,
					},
				},
			}).success,
		).toBe(true);
	});
});
