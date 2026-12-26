import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
	upsertPlatformMock,
	upsertProductMock,
	resolveSellerMock,
	findLatestPriceHistoryMock,
	find30DayPriceBaselineMock,
	insertPriceHistoryMock,
	evaluateOrRecordQuarantineMock,
	withProductIngestionLocksMock,
} = vi.hoisted(() => ({
	upsertPlatformMock: vi.fn(),
	upsertProductMock: vi.fn(),
	resolveSellerMock: vi.fn(),
	findLatestPriceHistoryMock: vi.fn(),
	find30DayPriceBaselineMock: vi.fn(),
	insertPriceHistoryMock: vi.fn(),
	evaluateOrRecordQuarantineMock: vi.fn(),
	withProductIngestionLocksMock: vi.fn(
		async (_keys: string[], action: () => Promise<Response>) => action(),
	),
}));

vi.mock("@/src/api/rateLimiter", () => ({
	isRateLimited: vi.fn(() => false),
}));

vi.mock("@/src/db/queries", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/src/db/queries")>();
	return {
		...actual,
		upsertPlatform: upsertPlatformMock,
		upsertProduct: upsertProductMock,
		resolveSeller: resolveSellerMock,
		findLatestPriceHistory: findLatestPriceHistoryMock,
		find30DayPriceBaseline: find30DayPriceBaselineMock,
		insertPriceHistory: insertPriceHistoryMock,
		evaluateOrRecordQuarantine: evaluateOrRecordQuarantineMock,
		withProductIngestionLocks: withProductIngestionLocksMock,
	};
});

import { POST } from "@/app/api/v1/ingest/route";

function makeRequest(body: Record<string, unknown>, installId = "11111111-1111-4111-8111-111111111111") {
	return new Request("https://daam.odtechlab.com/api/v1/ingest", {
		method: "POST",
		headers: {
			"content-type": "application/json",
			"x-daam-install-id": installId,
		},
		body: JSON.stringify(body),
	});
}

function makeLatest(overrides: Record<string, unknown> = {}) {
	return {
		id: 1,
		sellerId: 10,
		dealPrice: 2549,
		mrp: null,
		inStock: true,
		sellerType: "platform" as const,
		buyBoxPrice: 2549,
		listPrice: null,
		couponDiscount: null,
		shippingCost: 0,
		isLightningDeal: false,
		sellerName: "RetailNet",
		fulfillmentType: "unknown" as const,
		newOfferCount: 1,
		lowestNewPrice: 2549,
		salesRank: null,
		rating: 4.3,
		reviewCount: 50,
		locationKey: null,
		sourceConfidence: "pdp_json",
		recordedAt: new Date("2026-12-26T11:00:00Z"),
		...overrides,
	};
}

describe("POST /api/v1/ingest (4-stage guard & 2-hit quorum)", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-12-26T12:00:00Z"));
		vi.clearAllMocks();
		upsertPlatformMock.mockResolvedValue(1);
		upsertProductMock.mockResolvedValue(101);
		resolveSellerMock.mockResolvedValue(10);
		find30DayPriceBaselineMock.mockResolvedValue({ median30d: null, snapshotCount30d: 1 });
		insertPriceHistoryMock.mockResolvedValue(undefined);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("accepts first-ever Flipkart log (mrp: 2549, dealPrice: 764) with HTTP 200", async () => {
		findLatestPriceHistoryMock.mockResolvedValueOnce(null);

		const res = await POST(
			makeRequest({
				platform: "flipkart",
				productId: "MOB123",
				title: "Flipkart Product",
				dealPrice: 764,
				mrp: 2549,
				currency: "INR",
				inStock: true,
				extractionMethod: "main_state",
				sourceConfidence: "pdp_json",
				timestamp: Date.now(),
			}),
		);

		expect(res.status).toBe(200);
		const json = await res.json();
		expect(json.status).toBe("inserted");
		expect(insertPriceHistoryMock).toHaveBeenCalledTimes(1);
	});

	it("quarantines sharp drop on hit #1 (202) and promotes on hit #2 (200)", async () => {
		findLatestPriceHistoryMock.mockResolvedValue(makeLatest({ dealPrice: 2549 }));
		evaluateOrRecordQuarantineMock
			.mockResolvedValueOnce({ outcome: "quarantined" })
			.mockResolvedValueOnce({ outcome: "promoted" });

		const hit1 = await POST(
			makeRequest(
				{
					platform: "flipkart",
					productId: "MOB123",
					title: "Flipkart Product",
					dealPrice: 764,
					mrp: null,
					currency: "INR",
					inStock: true,
					extractionMethod: "main_state",
					sourceConfidence: "pdp_json",
					timestamp: Date.now(),
				},
				"11111111-1111-4111-8111-111111111111",
			),
		);
		expect(hit1.status).toBe(202);
		const hit1Json = await hit1.json();
		expect(hit1Json.status).toBe("quarantined");
		expect(hit1Json.reason).toBe("awaiting_quorum");
		expect(insertPriceHistoryMock).not.toHaveBeenCalled();

		const hit2 = await POST(
			makeRequest(
				{
					platform: "flipkart",
					productId: "MOB123",
					title: "Flipkart Product",
					dealPrice: 770,
					mrp: null,
					currency: "INR",
					inStock: true,
					extractionMethod: "main_state",
					sourceConfidence: "pdp_json",
					timestamp: Date.now(),
				},
				"22222222-2222-4222-8222-222222222222",
			),
		);
		expect(hit2.status).toBe(200);
		const hit2Json = await hit2.json();
		expect(hit2Json.status).toBe("promoted");
		expect(insertPriceHistoryMock).toHaveBeenCalledTimes(1);
	});

	it("rejects >95% off MRP parser glitches with HTTP 422", async () => {
		const res = await POST(
			makeRequest({
				platform: "flipkart",
				productId: "MOB123",
				title: "Flipkart Product",
				dealPrice: 10,
				mrp: 5000,
				currency: "INR",
				inStock: true,
				extractionMethod: "dom_selector",
				timestamp: Date.now(),
			}),
		);

		expect(res.status).toBe(422);
		const json = await res.json();
		expect(json.status).toBe("rejected");
		expect(json.reason).toBe("EXTREME_PARSER_GLITCH");
		expect(insertPriceHistoryMock).not.toHaveBeenCalled();
	});

	it("sanitizes inherited mrp < dealPrice to null and inserts", async () => {
		findLatestPriceHistoryMock.mockResolvedValueOnce(
			makeLatest({ dealPrice: 500, mrp: 500, listPrice: 500 }),
		);

		const res = await POST(
			makeRequest({
				platform: "flipkart",
				productId: "MOB123",
				title: "Flipkart Product",
				dealPrice: 764,
				currency: "INR",
				inStock: true,
				extractionMethod: "dom_selector",
				timestamp: Date.now(),
			}),
		);

		expect(res.status).toBe(200);
		expect(insertPriceHistoryMock).toHaveBeenCalledWith(
			expect.objectContaining({
				dealPrice: 764,
				mrp: null,
				listPrice: null,
			}),
		);
	});
});
