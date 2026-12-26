export interface ParsedIngestResult {
	success: boolean;
	action: string;
	status?: string;
	reason?: string;
	productId: string;
}

export interface IngestResponseOutcome {
	kind: "inserted_or_promoted" | "quarantined" | "deduplicated" | "retryable_error" | "rejected_non_retryable";
	status: number;
	shouldDequeue: boolean;
	shouldRetry: boolean;
	shouldIncrementContributions: boolean;
	syncStage: "pushed" | "error" | "idle";
	result?: ParsedIngestResult;
}

export function isRetryableIngestStatus(status: number): boolean {
	return status === 408 || status === 429 || status >= 500;
}

export async function classifyIngestResponse(
	response: Pick<Response, "ok" | "status" | "json">,
	fallbackProductId: string,
): Promise<IngestResponseOutcome> {
	if (!response.ok) {
		if (isRetryableIngestStatus(response.status)) {
			return {
				kind: "retryable_error",
				status: response.status,
				shouldDequeue: false,
				shouldRetry: true,
				shouldIncrementContributions: false,
				syncStage: "error",
			};
		}
		return {
			kind: "rejected_non_retryable",
			status: response.status,
			shouldDequeue: true,
			shouldRetry: false,
			shouldIncrementContributions: false,
			syncStage: "idle",
		};
	}

	let parsed: ParsedIngestResult;
	try {
		parsed = (await response.json()) as ParsedIngestResult;
	} catch {
		parsed = {
			success: true,
			action: response.status === 202 ? "QUARANTINED_PRICE_CHANGE" : "INSERTED_PRICE_CHANGE",
			status: response.status === 202 ? "quarantined" : undefined,
			productId: fallbackProductId,
		};
	}

	if (
		response.status === 202 ||
		parsed.status === "quarantined" ||
		parsed.action === "QUARANTINED_PRICE_CHANGE"
	) {
		return {
			kind: "quarantined",
			status: response.status,
			shouldDequeue: true,
			shouldRetry: false,
			shouldIncrementContributions: false,
			syncStage: "pushed",
			result: parsed,
		};
	}

	const isPromotedOrInserted =
		parsed.success &&
		(parsed.action === "INSERTED_PRICE_CHANGE" ||
			parsed.action === "PROMOTED_PRICE_CHANGE" ||
			parsed.status === "promoted" ||
			parsed.status === "inserted");

	return {
		kind: isPromotedOrInserted ? "inserted_or_promoted" : "deduplicated",
		status: response.status,
		shouldDequeue: true,
		shouldRetry: false,
		shouldIncrementContributions: isPromotedOrInserted,
		syncStage: "pushed",
		result: parsed,
	};
}
