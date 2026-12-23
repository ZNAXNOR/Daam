export type TimeframeKey = "1M" | "3M" | "6M" | "1Y";

export interface LocalProductRow {
	id: number;
	asin_or_sku: string;
	title: string;
	brand: string | null;
	category: string;
	image_url: string | null;
	marketplace: string;
	current_price: number;
	mrp: number | null;
	delivery_eta: string | null;
	in_stock: boolean;
	product_url: string | null;
	updated_at: string;
}

export interface LocalPriceSnapshotPoint {
	id: number;
	price: number;
	captured_at: string;
}

export interface LocalProductDetailResponse {
	product: LocalProductRow;
	canonicalKey: string;
	comparisons: LocalProductRow[];
	priceHistory: {
		byMarketplace: Record<string, LocalPriceSnapshotPoint[]>;
		timeframes: Record<TimeframeKey, Record<string, LocalPriceSnapshotPoint[]>>;
	};
	stats: {
		lowestPrice: number;
		highestPrice: number;
		averagePrice: number;
		lowestMarketplace: string;
		storeCount: number;
		snapshotCount: number;
	};
}

export interface LocalIngestResponse {
	success: boolean;
	action:
		| "INSERTED_NEW"
		| "INSERTED_PRICE_CHANGE"
		| "UPDATED_METADATA"
		| "SKIPPED_DEDUPLICATED"
		| "REJECTED_ANOMALY";
	productId: string;
	snapshotAppended?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLocalProductRow(value: unknown): value is LocalProductRow {
	if (!isRecord(value)) {
		return false;
	}
	return (
		typeof value.id === "number" &&
		typeof value.asin_or_sku === "string" &&
		typeof value.title === "string" &&
		typeof value.marketplace === "string" &&
		typeof value.current_price === "number" &&
		Number.isFinite(value.current_price) &&
		typeof value.in_stock === "boolean" &&
		typeof value.updated_at === "string"
	);
}

export function isLocalProductDetailResponse(
	value: unknown,
): value is LocalProductDetailResponse {
	if (!isRecord(value)) {
		return false;
	}
	return (
		isLocalProductRow(value.product) &&
		Array.isArray(value.comparisons) &&
		value.comparisons.every(isLocalProductRow) &&
		isRecord(value.priceHistory) &&
		isRecord(value.priceHistory.byMarketplace) &&
		isRecord(value.priceHistory.timeframes) &&
		isRecord(value.stats) &&
		typeof value.stats.lowestPrice === "number" &&
		typeof value.stats.highestPrice === "number" &&
		typeof value.stats.snapshotCount === "number"
	);
}

export function formatINR(value: number): string {
	const rounded = Math.round(value);
	try {
		return `₹${rounded.toLocaleString("en-IN")}`;
	} catch {
		return `₹${rounded}`;
	}
}

export function formatShortDate(isoString: string): string {
	const timestamp = Date.parse(isoString);
	if (!Number.isFinite(timestamp)) {
		return "—";
	}
	return new Date(timestamp).toLocaleDateString("en-IN", {
		month: "short",
		day: "2-digit",
	});
}

export function formatFreshness(updatedAt: string): string {
	const timestamp = Date.parse(updatedAt);
	if (!Number.isFinite(timestamp)) {
		return "Updated recently";
	}
	const diffMs = Math.max(0, Date.now() - timestamp);
	const diffMin = Math.floor(diffMs / 60_000);
	if (diffMin < 1) {
		return "Updated just now";
	}
	if (diffMin < 60) {
		return `Updated ${diffMin}m ago`;
	}
	const diffHrs = Math.floor(diffMin / 60);
	if (diffHrs < 24) {
		return `Updated ${diffHrs}h ago`;
	}
	const diffDays = Math.floor(diffHrs / 24);
	if (diffDays < 30) {
		return `Updated ${diffDays}d ago`;
	}
	return `Updated ${formatShortDate(updatedAt)}`;
}
