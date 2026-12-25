import type {
	MiniVerdict,
	ProductDetailResponse,
	ProductRow,
	ProductVerdict,
	TimeframeKey,
} from "@daam/contracts";
import type { PriceHistoryPoint, Product } from "@/lib/api";
import type { ProductCardProps } from "@/components/ProductCard";

const PLATFORM_DISPLAY_MAP: Record<string, string> = {
	amazon: "Amazon",
	amazon_in: "Amazon",
	amazon_us: "Amazon US",
	flipkart: "Flipkart",
	blinkit: "Blinkit",
	zepto: "Zepto",
	swiggy_instamart: "Swiggy Instamart",
	instamart: "Swiggy Instamart",
	bigbasket: "BigBasket",
	tata_1mg: "Tata 1mg",
	tata_1mg_labs: "Tata 1mg Labs",
	"1mg": "Tata 1mg",
	pharmeasy: "PharmEasy",
	pharmeasy_labs: "PharmEasy Diagnostics",
	truemeds: "Truemeds",
	truemeds_labs: "Truemeds Labs",
	netmeds: "Netmeds",
	orange_health: "Orange Health",
	orangelabs: "Orange Health",
	apollo_pharmacy: "Apollo Pharmacy",
	apollo_247: "Apollo 24|7",
	croma: "Croma",
	reliance_digital: "Reliance Digital",
	walmart: "Walmart",
	target: "Target",
};

/**
 * Normalizes backend platform slugs or raw marketplace strings into clean display labels.
 * Never filters against `retailersConfig`.
 */
export function formatMarketplaceName(slug: string | null | undefined): string {
	const raw = (slug ?? "").trim();
	if (!raw) return "Store";

	const key = raw.toLowerCase();
	if (PLATFORM_DISPLAY_MAP[key]) {
		return PLATFORM_DISPLAY_MAP[key];
	}

	// If already a human-readable label with spaces or mixed case, preserve it cleanly.
	if (!key.includes("_") && /[A-Z]/.test(raw)) {
		return raw;
	}

	return key
		.split(/[_-]+/)
		.filter(Boolean)
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(" ");
}

/**
 * Maps a live `ProductRow` from `GET /api/v1/products` into a `SearchBar` suggestion item.
 */
export function productRowToSearchSuggestion(row: ProductRow): Product {
	const marketplace = formatMarketplaceName(row.marketplace);
	const variantParts = [row.brand, marketplace, row.delivery_eta].filter(
		(part): part is string => Boolean(part && part.trim()),
	);
	const hasValidPrice =
		typeof row.current_price === "number" &&
		Number.isFinite(row.current_price) &&
		row.current_price > 0;

	return {
		id: row.asin_or_sku || String(row.id),
		name: row.title,
		brand: row.brand ?? marketplace,
		variant: variantParts.join(" · ") || marketplace,
		subtitle: row.category,
		category: row.category,
		channels: [row.category],
		specifications: [],
		tags: [marketplace, row.category],
		imageUrl: row.image_url,
		storePriceMap: hasValidPrice ? { [marketplace]: row.current_price } : {},
		canonicalId: row.asin_or_sku,
	};
}

/**
 * Maps a live `ProductRow` into single-store-safe `ProductCard` props.
 */
export function productRowToCardProps(
	row: ProductRow,
): Omit<ProductCardProps, "onOpen"> {
	const marketplace = formatMarketplaceName(row.marketplace);
	const hasValidPrice =
		typeof row.current_price === "number" &&
		Number.isFinite(row.current_price) &&
		row.current_price > 0;
	const variantParts = [row.brand, row.category, row.delivery_eta].filter(
		(part): part is string => Boolean(part && part.trim()),
	);

	return {
		product: {
			id: row.asin_or_sku || String(row.id),
			name: row.title,
			variant: variantParts.join(" · ") || marketplace,
			imageUrl: row.image_url,
		},
		minPrice: hasValidPrice ? row.current_price : 0,
		maxPrice: hasValidPrice ? row.current_price : 0,
		offerCount: 1,
		marketplaceLabel: marketplace,
		mrp: row.mrp,
		inStock: row.in_stock,
	};
}

export interface AdaptedProductDetail {
	product: ProductRow & { marketplaceLabel: string };
	comparisons: Array<ProductRow & { marketplaceLabel: string }>;
	historyByTimeframe: Record<TimeframeKey, Record<string, PriceHistoryPoint[]>>;
	stats: ProductDetailResponse["stats"];
}

/**
 * Maps `ProductDetailResponse` from `/api/v1/products/[asinOrId]` into view-ready props
 * without filtering against `retailersConfig` or touching `DaamContext`.
 */
export function productDetailToViewProps(
	detail: ProductDetailResponse,
): AdaptedProductDetail {
	const historyByTimeframe = (
		Object.keys(detail.priceHistory.timeframes) as TimeframeKey[]
	).reduce(
		(acc, tf) => {
			const marketMap = detail.priceHistory.timeframes[tf] ?? {};
			const mapped: Record<string, PriceHistoryPoint[]> = {};
			for (const [market, pts] of Object.entries(marketMap)) {
				const label = formatMarketplaceName(market);
				mapped[label] = (pts ?? []).map((pt, index) => ({
					index,
					price: pt.price,
					timestamp: pt.captured_at,
				}));
			}
			acc[tf] = mapped;
			return acc;
		},
		{} as Record<TimeframeKey, Record<string, PriceHistoryPoint[]>>,
	);

	return {
		product: {
			...detail.product,
			marketplaceLabel: formatMarketplaceName(detail.product.marketplace),
		},
		comparisons: detail.comparisons.map((item) => ({
			...item,
			marketplaceLabel: formatMarketplaceName(item.marketplace),
		})),
		historyByTimeframe,
		stats: detail.stats,
	};
}

export interface VerdictBadgeProps {
	label: string;
	tone: "neutral" | "positive" | "warning" | "negative";
	badgeClass: string;
}

const VERDICT_TONE_CLASSES: Record<VerdictBadgeProps["tone"], string> = {
	positive:
		"border-positive/30 bg-positive/12 text-positive dark:border-positive/35 dark:bg-positive/15",
	warning:
		"border-warning/30 bg-warning/12 text-warning dark:border-warning/35 dark:bg-warning/15",
	negative:
		"border-negative/30 bg-negative/12 text-negative dark:border-negative/35 dark:bg-negative/15",
	neutral: "border-hairline bg-surface-subtle text-ink-secondary",
};

/**
 * Maps `/api/v1/products/verdicts` (`MiniVerdict`) or `ProductVerdict` into badge props.
 */
export function verdictToBadgeProps(
	verdict: Pick<MiniVerdict | ProductVerdict, "label" | "tone">,
): VerdictBadgeProps {
	return {
		label: verdict.label,
		tone: verdict.tone,
		badgeClass: VERDICT_TONE_CLASSES[verdict.tone] ?? VERDICT_TONE_CLASSES.neutral,
	};
}
