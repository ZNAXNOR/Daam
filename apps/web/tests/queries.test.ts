import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pgDialect = new PgDialect();

const {
	selectMock,
	fromMock,
	innerJoinMock,
	leftJoinMock,
	whereMock,
	orderByMock,
	limitMock,
	insertMock,
	valuesMock,
	deleteMock,
	deleteWhereMock,
} = vi.hoisted(() => ({
	selectMock: vi.fn(),
	fromMock: vi.fn(),
	innerJoinMock: vi.fn(),
	leftJoinMock: vi.fn(),
	whereMock: vi.fn(),
	orderByMock: vi.fn(),
	limitMock: vi.fn(),
	insertMock: vi.fn(),
	valuesMock: vi.fn(),
	deleteMock: vi.fn(),
	deleteWhereMock: vi.fn(),
}));

vi.mock("@/src/db", () => ({
	db: {
		select: selectMock,
		insert: insertMock,
		delete: deleteMock,
	},
}));

vi.mock("../src/db/index", () => ({
	db: {
		select: selectMock,
		insert: insertMock,
		delete: deleteMock,
	},
}));

import {
	evaluateOrRecordQuarantine,
	findLatestPriceHistory,
	getPriceHistorySnapshotDecision,
	getProductIntelligence,
	sanitizeAndValidatePriceInput,
} from "../src/db/queries";

function makeLatest(overrides: Record<string, unknown> = {}) {
	return {
		id: 1,
		sellerId: 10,
		dealPrice: 1000,
		mrp: 1500,
		inStock: true,
		sellerType: "platform" as const,
		buyBoxPrice: 1000,
		listPrice: 1500,
		couponDiscount: null,
		shippingCost: 0,
		isLightningDeal: false,
		sellerName: "Appario",
		fulfillmentType: "amazon" as const,
		newOfferCount: 2,
		lowestNewPrice: 1000,
		salesRank: 50,
		rating: 4.5,
		reviewCount: 100,
		locationKey: null,
		sourceConfidence: "pdp_json" as string | null,
		recordedAt: new Date("2026-12-01T00:00:00Z"),
		...overrides,
	};
}

describe("sanitizeAndValidatePriceInput (Stage A)", () => {
	it("rejects non-positive prices and >95% off MRP parser glitches", () => {
		expect(sanitizeAndValidatePriceInput(0, 1000)).toEqual({
			valid: false,
			reason: "INVALID_DEAL_PRICE",
		});
		expect(sanitizeAndValidatePriceInput(10, 5000)).toEqual({
			valid: false,
			reason: "EXTREME_PARSER_GLITCH",
		});
	});

	it("sanitizes inverted mrp < dealPrice to null instead of rejecting", () => {
		expect(sanitizeAndValidatePriceInput(764, 500)).toEqual({
			valid: true,
			dealPrice: 764,
			mrp: null,
		});
	});
});

describe("getPriceHistorySnapshotDecision", () => {
	it("inserts when no previous row exists", () => {
		expect(
			getPriceHistorySnapshotDecision(null, {
				dealPrice: 1000,
				mrp: 1500,
				inStock: true,
			}),
		).toBe("insert");
	});

	it("skips unchanged observations without heartbeat bloat", () => {
		const latest = makeLatest();
		expect(
			getPriceHistorySnapshotDecision(latest, {
				dealPrice: 1000,
				mrp: 1500,
				listPrice: 1500,
				couponDiscount: null,
				inStock: true,
				sellerId: 10,
				sellerName: "Appario",
				fulfillmentType: "amazon",
			}),
		).toBe("skip");
	});

	it("inserts when coupon, MRP, or seller changes", () => {
		const latest = makeLatest();
		expect(
			getPriceHistorySnapshotDecision(latest, {
				dealPrice: 1000,
				mrp: 1500,
				couponDiscount: 100,
				inStock: true,
			}),
		).toBe("insert");

		expect(
			getPriceHistorySnapshotDecision(latest, {
				dealPrice: 1000,
				mrp: 1600,
				inStock: true,
			}),
		).toBe("insert");

		expect(
			getPriceHistorySnapshotDecision(latest, {
				dealPrice: 1000,
				mrp: 1500,
				inStock: true,
				sellerName: "Cloudtail",
			}),
		).toBe("insert");
	});

	it("accepts first-ever Flipkart log even with steep discount from MRP", () => {
		expect(
			getPriceHistorySnapshotDecision(
				null,
				{
					dealPrice: 764,
					mrp: 2549,
					inStock: true,
					sourceConfidence: "pdp_json",
				},
				"ecommerce",
			),
		).toBe("insert");
	});

	it("auto-accepts MRP-correction override when latest.dealPrice matches incoming.mrp within ±2%", () => {
		const latest = makeLatest({ dealPrice: 2549, mrp: 2549 });
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{
					dealPrice: 764,
					mrp: 2549,
					inStock: true,
					sourceConfidence: "pdp_dom",
				},
				"ecommerce",
				{ now: new Date("2026-12-01T01:00:00Z") },
			),
		).toBe("insert");
	});

	it("auto-accepts confidence upgrade from listing_card to pdp_json or pdp_dom", () => {
		const latest = makeLatest({ dealPrice: 2549, mrp: null, sourceConfidence: "listing_card" });
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{
					dealPrice: 764,
					mrp: null,
					inStock: true,
					sourceConfidence: "pdp_json",
				},
				"ecommerce",
				{ now: new Date("2026-12-01T01:00:00Z") },
			),
		).toBe("insert");
	});

	it("applies time-decay (>72h) and rolling 30d median baseline", () => {
		const latest = makeLatest({ dealPrice: 2549, mrp: null, sourceConfidence: "pdp_json" });

		// 1h later, no MRP match, 70% drop -> quarantine
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 764, mrp: null, inStock: true, sourceConfidence: "pdp_json" },
				"ecommerce",
				{ now: new Date("2026-12-01T01:00:00Z") },
			),
		).toBe("quarantine");

		// 80h later (>72h), 70% drop <= 75% stale limit -> insert
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 764, mrp: null, inStock: true, sourceConfidence: "pdp_json" },
				"ecommerce",
				{ now: new Date("2026-12-04T08:00:00Z") },
			),
		).toBe("insert");

		// Rolling 30d median (800) breaks pre-sale hike (2549) -> insert
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 764, mrp: null, inStock: true, sourceConfidence: "pdp_json" },
				"ecommerce",
				{
					now: new Date("2026-12-01T01:00:00Z"),
					median30d: 800,
					snapshotCount30d: 6,
				},
			),
		).toBe("insert");
	});

	it("applies vertical-aware price-drop thresholds for quick_commerce, pharma, and lab_test", () => {
		const latest = makeLatest({ dealPrice: 1000, mrp: 1500, sourceConfidence: "pdp_json" });
		const oneHourLater = new Date("2026-12-01T01:00:00Z");

		// quick_commerce: accepts 35% drop, quarantines >40%
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 650, mrp: 1500, inStock: true },
				"quick_commerce",
				{ now: oneHourLater },
			),
		).toBe("insert");
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 550, mrp: 1500, inStock: true },
				"quick_commerce",
				{ now: oneHourLater },
			),
		).toBe("quarantine");

		// pharma: accepts 35% drop, quarantines >40%
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 650, mrp: 1500, inStock: true },
				"pharma",
				{ now: oneHourLater },
			),
		).toBe("insert");
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 550, mrp: 1500, inStock: true },
				"pharma",
				{ now: oneHourLater },
			),
		).toBe("quarantine");

		// lab_test: accepts 55% drop, quarantines >55% within 72h
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 450, mrp: 1500, inStock: true },
				"lab_test",
				{ now: oneHourLater },
			),
		).toBe("insert");
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 300, mrp: 1500, inStock: true },
				"lab_test",
				{ now: oneHourLater },
			),
		).toBe("quarantine");
	});
});

describe("locationKey scoping in queries", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		limitMock.mockResolvedValue([]);
		orderByMock.mockImplementation(() => ({ limit: limitMock }));
		whereMock.mockImplementation(() => ({ orderBy: orderByMock }));
		leftJoinMock.mockImplementation(() => ({ where: whereMock }));
		innerJoinMock.mockImplementation(() => ({ leftJoin: leftJoinMock }));
		fromMock.mockImplementation(() => ({
			where: whereMock,
			innerJoin: innerJoinMock,
		}));
		selectMock.mockImplementation(() => ({ from: fromMock }));
	});

	it("scopes findLatestPriceHistory by locationKey when provided and null when omitted", async () => {
		await findLatestPriceHistory(42, "in-400703");
		expect(whereMock).toHaveBeenCalledTimes(1);
		const scopedQuery = pgDialect.sqlToQuery(whereMock.mock.calls[0]?.[0]);
		expect(scopedQuery.params).toContain("in-400703");

		await findLatestPriceHistory(42, null);
		expect(whereMock).toHaveBeenCalledTimes(2);
		const nationalQuery = pgDialect.sqlToQuery(whereMock.mock.calls[1]?.[0]);
		expect(nationalQuery.sql.toLowerCase()).toContain("is null");
		expect(nationalQuery.params).not.toContain("in-400703");
	});

	it("scopes getProductIntelligence medians/history by locationKey when provided", async () => {
		orderByMock.mockResolvedValueOnce([
			{
				brand: "Daam",
				categoryPath: ["Grocery"],
				imageUrl: null,
				historyId: 1,
				dealPrice: 50,
				mrp: 60,
				inStock: true,
				buyBoxPrice: 50,
				listPrice: 60,
				couponDiscount: null,
				shippingCost: 0,
				isLightningDeal: false,
				sellerName: "Blinkit",
				fulfillmentType: "unknown",
				newOfferCount: null,
				lowestNewPrice: null,
				salesRank: null,
				rating: null,
				reviewCount: null,
				recordedAt: new Date("2026-12-01T00:00:00Z"),
			},
		]);

		const intel = await getProductIntelligence("blinkit", "BLK123", "in-400703");
		expect(intel?.stats.medianPrice).toBe(50);
		const joinQuery = pgDialect.sqlToQuery(leftJoinMock.mock.calls[0]?.[1]);
		expect(joinQuery.params).toContain("in-400703");
	});
});

describe("evaluateOrRecordQuarantine (2-hit quorum)", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		valuesMock.mockResolvedValue(undefined);
		insertMock.mockImplementation(() => ({ values: valuesMock }));
		deleteWhereMock.mockResolvedValue(undefined);
		deleteMock.mockImplementation(() => ({ where: deleteWhereMock }));
		fromMock.mockImplementation(() => ({ where: whereMock }));
		selectMock.mockImplementation(() => ({ from: fromMock }));
	});

	it("quarantines hit #1 and promotes on distinct reporter within ±5%", async () => {
		const t0 = new Date("2026-12-26T12:00:00Z");
		whereMock.mockResolvedValueOnce([]);
		const res1 = await evaluateOrRecordQuarantine({
			productId: 101,
			locationKey: null,
			dealPrice: 764,
			mrp: null,
			sourceConfidence: "pdp_json",
			reporterHash: "hash_A",
			now: t0,
		});
		expect(res1.outcome).toBe("quarantined");
		expect(insertMock).toHaveBeenCalledTimes(1);

		whereMock.mockResolvedValueOnce([
			{
				id: 1,
				dealPrice: 764,
				reporterHash: "hash_A",
				observedAt: t0,
			},
		]);
		const res2 = await evaluateOrRecordQuarantine({
			productId: 101,
			locationKey: null,
			dealPrice: 770,
			mrp: null,
			sourceConfidence: "pdp_json",
			reporterHash: "hash_B",
			now: new Date("2026-12-26T12:01:00Z"),
		});
		expect(res2.outcome).toBe("promoted");
		expect(deleteMock).toHaveBeenCalledTimes(2);
	});

	it("keeps same reporter quarantined within 2 minutes and promotes after 15 minutes", async () => {
		const t0 = new Date("2026-12-26T12:00:00Z");
		whereMock.mockResolvedValueOnce([
			{
				id: 1,
				dealPrice: 764,
				reporterHash: "hash_A",
				observedAt: t0,
			},
		]);
		const tooSoon = await evaluateOrRecordQuarantine({
			productId: 101,
			locationKey: null,
			dealPrice: 764,
			mrp: null,
			sourceConfidence: "pdp_json",
			reporterHash: "hash_A",
			now: new Date("2026-12-26T12:02:00Z"),
		});
		expect(tooSoon.outcome).toBe("quarantined");

		whereMock.mockResolvedValueOnce([
			{
				id: 1,
				dealPrice: 764,
				reporterHash: "hash_A",
				observedAt: t0,
			},
		]);
		const after15m = await evaluateOrRecordQuarantine({
			productId: 101,
			locationKey: null,
			dealPrice: 764,
			mrp: null,
			sourceConfidence: "pdp_json",
			reporterHash: "hash_A",
			now: new Date("2026-12-26T12:15:00Z"),
		});
		expect(after15m.outcome).toBe("promoted");
	});
});
