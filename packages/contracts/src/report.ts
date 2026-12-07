import type { StorePlatform } from "./product";

export interface ExtractorReportRequest {
	platform: StorePlatform;
	asin?: string;
	url: string;
	failureReason: string;
	selectorVersion: string;
	domHints: string[];
}

export interface ExtractorReportResponse {
	status: "created" | "existing";
	issueNumber: number;
	issueUrl: string;
}

const STORE_PLATFORMS: StorePlatform[] = [
	"amazon_in",
	"amazon_com",
	"amazon_uk",
	"amazon_de",
	"amazon_ca",
	"amazon_jp",
	"amazon_au",
	"flipkart",
	"walmart",
	"target",
];

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

export function isExtractorReportRequest(value: unknown): value is ExtractorReportRequest {
	return (
		isRecord(value) &&
		typeof value.platform === "string" &&
		STORE_PLATFORMS.includes(value.platform as StorePlatform) &&
		(value.asin === undefined || typeof value.asin === "string") &&
		typeof value.url === "string" &&
		typeof value.failureReason === "string" &&
		typeof value.selectorVersion === "string" &&
		Array.isArray(value.domHints) &&
		value.domHints.every((hint) => typeof hint === "string")
	);
}

export function isExtractorReportResponse(value: unknown): value is ExtractorReportResponse {
	if (typeof value !== "object" || value === null) {
		return false;
	}
	const response = value as Record<string, unknown>;
	return (
		(response.status === "created" || response.status === "existing") &&
		typeof response.issueNumber === "number" &&
		Number.isInteger(response.issueNumber) &&
		typeof response.issueUrl === "string"
	);
}
