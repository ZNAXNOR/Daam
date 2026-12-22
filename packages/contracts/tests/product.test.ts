import { describe, expect, it } from "vitest";
import {
	BatchIngestRequestSchema,
	BatchVerdictsQuerySchema,
	BatchVerdictsResponseSchema,
	ProductPayloadSchema,
	StorePlatformSchema,
	normalizeRoutePattern,
} from "../src/index";

describe("StorePlatformSchema", () => {
	it("accepts supported platforms including upcoming marketplaces", () => {
		for (const platform of ["amazon_in", "flipkart", "snapdeal", "blinkit"]) {
			expect(StorePlatformSchema.safeParse(platform).success).toBe(true);
		}
	});

	it("rejects unknown platforms", () => {
		expect(StorePlatformSchema.safeParse("unknown_store").success).toBe(false);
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
