import { describe, expect, it } from "vitest";
import { classifyIngestResponse } from "../src/utils/ingestResponse";

describe("classifyIngestResponse", () => {
	it("treats HTTP 202 quarantined response as a clean dequeue without sync error", async () => {
		const response = new Response(
			JSON.stringify({
				success: true,
				action: "QUARANTINED_PRICE_CHANGE",
				status: "quarantined",
				reason: "awaiting_quorum",
				productId: "MOB123",
			}),
			{
				status: 202,
				headers: { "content-type": "application/json" },
			},
		);

		const outcome = await classifyIngestResponse(response, "MOB123");
		expect(outcome.kind).toBe("quarantined");
		expect(outcome.shouldDequeue).toBe(true);
		expect(outcome.shouldRetry).toBe(false);
		expect(outcome.shouldIncrementContributions).toBe(false);
		expect(outcome.syncStage).toBe("pushed");
	});

	it("increments contributions for promoted (200) responses", async () => {
		const response = new Response(
			JSON.stringify({
				success: true,
				action: "PROMOTED_PRICE_CHANGE",
				status: "promoted",
				productId: "MOB123",
			}),
			{
				status: 200,
				headers: { "content-type": "application/json" },
			},
		);

		const outcome = await classifyIngestResponse(response, "MOB123");
		expect(outcome.kind).toBe("inserted_or_promoted");
		expect(outcome.shouldDequeue).toBe(true);
		expect(outcome.shouldIncrementContributions).toBe(true);
		expect(outcome.syncStage).toBe("pushed");
	});

	it("dequeues non-retryable 422 rejections silently without surfacing sync error", async () => {
		const response = new Response(
			JSON.stringify({
				success: false,
				action: "REJECTED_ANOMALY",
				status: "rejected",
				productId: "MOB123",
			}),
			{
				status: 422,
				headers: { "content-type": "application/json" },
			},
		);

		const outcome = await classifyIngestResponse(response, "MOB123");
		expect(outcome.kind).toBe("rejected_non_retryable");
		expect(outcome.shouldDequeue).toBe(true);
		expect(outcome.shouldRetry).toBe(false);
		expect(outcome.syncStage).toBe("idle");
	});
});
