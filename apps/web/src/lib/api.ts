import type {
	BatchVerdictsResponse,
	CatalogSearchResponse,
	MiniVerdict,
	ProductDetailResponse,
	StorePlatform,
} from "@daam/contracts";

export type ShoppingCategory =
	| "All Shopping"
	| "Quick Commerce"
	| "E-commerce"
	| "Pharma"
	| "Lab Tests";

export type TimeframePeriod = "1M" | "3M" | "6M" | "1Y";

export interface PriceHistoryPoint {
	index: number;
	price: number;
	timestamp?: string;
}

export interface Product {
	id: string;
	name: string;
	brand: string;
	variant: string;
	subtitle: string;
	category: string;
	channels: string[];
	specifications: string[];
	tags: string[];
	imageUrl?: string | null;
	storePriceMap: Record<string, number>;
	canonicalId?: string;
}

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";

export async function searchCatalog(params: {
	q?: string;
	category?: string;
	marketplace?: string;
	signal?: AbortSignal;
}): Promise<CatalogSearchResponse> {
	const qs = new URLSearchParams();
	if (params.q?.trim()) qs.set("q", params.q.trim());
	if (params.category && params.category !== "All Shopping") {
		qs.set("category", params.category);
	}
	if (params.marketplace?.trim()) {
		qs.set("marketplace", params.marketplace.trim());
	}

	const query = qs.toString();
	const url = `${API_BASE_URL}/api/v1/products${query ? `?${query}` : ""}`;
	const res = await fetch(url, {
		cache: "no-store",
		signal: params.signal,
	});

	if (!res.ok) {
		throw new Error(`Catalog search failed (${res.status})`);
	}

	return (await res.json()) as CatalogSearchResponse;
}

export async function fetchCatalogProductDetail(
	asinOrId: string,
): Promise<ProductDetailResponse | null> {
	try {
		const res = await fetch(`${API_BASE_URL}/api/v1/products/${encodeURIComponent(asinOrId)}`, {
			cache: "no-store",
		});
		if (!res.ok) return null;
		return (await res.json()) as ProductDetailResponse;
	} catch {
		return null;
	}
}

export async function fetchProductVerdicts(params: {
	platform: StorePlatform;
	ids: string[];
	locationKey?: string;
	signal?: AbortSignal;
}): Promise<Record<string, MiniVerdict>> {
	if (params.ids.length === 0) return {};
	const qs = new URLSearchParams();
	qs.set("platform", params.platform);
	qs.set("ids", params.ids.slice(0, 20).join(","));
	if (params.locationKey) qs.set("locationKey", params.locationKey);

	const res = await fetch(`${API_BASE_URL}/api/v1/products/verdicts?${qs.toString()}`, {
		cache: "no-store",
		signal: params.signal,
	});

	if (!res.ok) {
		throw new Error(`Verdicts fetch failed (${res.status})`);
	}

	const data = (await res.json()) as BatchVerdictsResponse;
	return data.verdicts ?? {};
}
