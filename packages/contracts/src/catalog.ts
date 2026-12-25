import type { IngestionResponse } from "./product";

export type TimeframeKey = "1M" | "3M" | "6M" | "1Y";

export interface PriceSnapshotPoint {
	id: number;
	price: number;
	captured_at: string;
}

export interface ProductRow {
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

export interface CatalogSearchResponse {
	count: number;
	products: ProductRow[];
}

export interface ProductDetailResponse {
	product: ProductRow;
	canonicalKey: string;
	comparisons: ProductRow[];
	priceHistory: {
		byMarketplace: Record<string, PriceSnapshotPoint[]>;
		timeframes: Record<TimeframeKey, Record<string, PriceSnapshotPoint[]>>;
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

export interface IngestResult extends IngestionResponse {
	snapshotAppended?: boolean;
	product?: ProductRow;
	error?: string;
}
