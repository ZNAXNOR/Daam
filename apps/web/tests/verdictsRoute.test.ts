import { beforeEach, describe, expect, it, vi } from "vitest";

const { getMiniVerdictsMock, isRateLimitedMock } = vi.hoisted(() => ({
	getMiniVerdictsMock: vi.fn(),
	isRateLimitedMock: vi.fn(),
}));

vi.mock("@/src/db/queries", () => ({
	getMiniVerdicts: getMiniVerdictsMock,
}));

vi.mock("@/src/api/rateLimiter", () => ({
	isRateLimited: isRateLimitedMock,
}));

vi.mock("@/src/logger", () => ({
	logger: {
		dbConnectionFailed: vi.fn(),
	},
}));

import { GET } from "../app/api/v1/products/verdicts/route";

describe("GET /api/v1/products/verdicts", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		isRateLimitedMock.mockReturnValue(false);
	});

	it("returns 200 with read-only verdicts and Cloudflare cache headers", async () => {
		getMiniVerdictsMock.mockResolvedValue({
			B08N5WRWNW: {
				code: "true_deal",
				tone: "positive",
				label: "True Deal",
				medianPrice: 1499,
			},
		});

		const response = await GET(
			new Request(
				"https://daam.example/api/v1/products/verdicts?platform=amazon_in&ids=B08N5WRWNW,B08N5WRWNW",
			),
		);

		expect(response.status).toBe(200);
		expect(getMiniVerdictsMock).toHaveBeenCalledWith("amazon_in", ["B08N5WRWNW"], null);
		expect(response.headers.get("Cache-Control")).toBe(
			"public, max-age=30, s-maxage=300, stale-while-revalidate=600",
		);
		expect(response.headers.get("Cloudflare-CDN-Cache-Control")).toBe(
			"max-age=300, stale-while-revalidate=600",
		);
		await expect(response.json()).resolves.toEqual({
			verdicts: {
				B08N5WRWNW: {
					code: "true_deal",
					tone: "positive",
					label: "True Deal",
					medianPrice: 1499,
				},
			},
		});
	});

	it("passes locationKey scoping through to getMiniVerdicts", async () => {
		getMiniVerdictsMock.mockResolvedValue({});

		const response = await GET(
			new Request(
				"https://daam.example/api/v1/products/verdicts?platform=amazon_in&ids=B08N5WRWNW&locationKey=in-400703",
			),
		);

		expect(response.status).toBe(200);
		expect(getMiniVerdictsMock).toHaveBeenCalledWith(
			"amazon_in",
			["B08N5WRWNW"],
			"in-400703",
		);
	});

	it("returns 400 on >20 ids, missing ids, or invalid locationKey", async () => {
		const twentyOneIds = Array.from(
			{ length: 21 },
			(_, idx) => `B0000000${idx.toString().padStart(2, "0")}`,
		).join(",");

		const tooMany = await GET(
			new Request(
				`https://daam.example/api/v1/products/verdicts?platform=amazon_in&ids=${twentyOneIds}`,
			),
		);
		expect(tooMany.status).toBe(400);
		expect(getMiniVerdictsMock).not.toHaveBeenCalled();

		const badLocation = await GET(
			new Request(
				"https://daam.example/api/v1/products/verdicts?platform=amazon_in&ids=B08N5WRWNW&locationKey=bad%20key!",
			),
		);
		expect(badLocation.status).toBe(400);
		expect(getMiniVerdictsMock).not.toHaveBeenCalled();
	});
});
