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

export function isAmazonListingPage(url: URL): boolean {
	if (!isAmazonIndiaHost(url.hostname)) {
		return false;
	}

	const pathname = url.pathname;
	if (pathname === "/") {
		return true;
	}
	if (/^\/l(?:\/|$)/i.test(pathname)) {
		return !hasLinkedProductId(url);
	}

	return (
		/^\/s(?:\/|$)/i.test(pathname) ||
		/^\/deals(?:\/|$)/i.test(pathname) ||
		/^\/gp\/(?:goldbox|bestsellers|new-releases|movers-and-shakers)(?:\/|$)/i.test(
			pathname,
		) ||
		/^\/gp\/browse\.html$/i.test(pathname) ||
		/^\/stores(?:\/|$)/i.test(pathname) ||
		/^\/(?:[^/]+\/)?b(?:\/|$)/i.test(pathname)
	);
}

export function isAmazonDiscoveryPage(url: URL): boolean {
	if (!isAmazonIndiaHost(url.hostname)) {
		return false;
	}
	if (/^\/(?:dp|gp\/product)(?:\/|$)/i.test(url.pathname)) {
		return false;
	}
	if (/^\/l(?:\/|$)/i.test(url.pathname) && hasLinkedProductId(url)) {
		return false;
	}
	return true;
}

function isAmazonIndiaHost(hostname: string): boolean {
	return hostname === "amazon.in" || hostname.endsWith(".amazon.in");
}

function hasLinkedProductId(url: URL): boolean {
	const productId = url.searchParams.get("asin") ?? url.searchParams.get("pd_rd_i");
	return Boolean(productId && /^[A-Z0-9]{10}$/i.test(productId));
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
