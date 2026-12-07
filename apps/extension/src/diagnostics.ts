import type { StorePlatform } from "@daam/contracts";

export type PageDiagnosticState =
	| "excluded"
	| "other_domain"
	| "search"
	| "product_ok"
	| "product_failed"
	| "unsure";

export interface PageDiagnostic {
	state: PageDiagnosticState;
	url: string;
	hostname: string;
	platform?: StorePlatform;
	asin?: string;
	failureReason?: string;
	domHints: string[];
	issue?: {
		status: "created" | "existing" | "failed";
		issueNumber?: number;
		issueUrl?: string;
	};
}

export function isPageDiagnostic(value: unknown): value is PageDiagnostic {
	if (typeof value !== "object" || value === null) {
		return false;
	}
	const diagnostic = value as Record<string, unknown>;
	return (
		["excluded", "other_domain", "search", "product_ok", "product_failed", "unsure"].includes(
			String(diagnostic.state),
		) &&
		typeof diagnostic.url === "string" &&
		typeof diagnostic.hostname === "string" &&
		Array.isArray(diagnostic.domHints) &&
		diagnostic.domHints.every((hint) => typeof hint === "string")
	);
}
