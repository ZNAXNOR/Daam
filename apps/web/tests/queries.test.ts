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
}));

vi.mock("@/src/db", () => ({
	db: {
		select: selectMock,
		insert: insertMock,
	},
}));

vi.mock("../src/db/index", () => ({
	db: {
		select: selectMock,
		insert: insertMock,
	},
}));

import {
	findLatestPriceHistory,
	getPriceHistorySnapshotDecision,
	getProductIntelligence,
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
		recordedAt: new Date("2026-12-01T00:00:00Z"),
		...overrides,
	};
}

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

	it("rejects >15% sudden price drops as anomaly for ecommerce", () => {
		const latest = makeLatest({ dealPrice: 1000 });
		expect(
			getPriceHistorySnapshotDecision(latest, {
				dealPrice: 800,
				mrp: 1500,
				inStock: true,
			}),
		).toBe("anomaly");

		expect(
			getPriceHistorySnapshotDecision(latest, {
				dealPrice: 860,
				mrp: 1500,
				inStock: true,
			}),
		).toBe("insert");
	});

	it("applies vertical-aware price-drop thresholds for quick_commerce, pharma, and lab_test", () => {
		const latest = makeLatest({ dealPrice: 1000 });

		// quick_commerce: accepts 30% drop, rejects >40%
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 700, mrp: 1500, inStock: true },
				"quick_commerce",
			),
		).toBe("insert");
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 550, mrp: 1500, inStock: true },
				"quick_commerce",
			),
		).toBe("anomaly");

		// pharma: accepts 30% drop, rejects >35%
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 700, mrp: 1500, inStock: true },
				"pharma",
			),
		).toBe("insert");
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 600, mrp: 1500, inStock: true },
				"pharma",
			),
		).toBe("anomaly");

		// lab_test: accepts 55% drop, rejects >65%
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 450, mrp: 1500, inStock: true },
				"lab_test",
			),
		).toBe("insert");
		expect(
			getPriceHistorySnapshotDecision(
				latest,
				{ dealPrice: 300, mrp: 1500, inStock: true },
				"lab_test",
			),
		).toBe("anomaly");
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
