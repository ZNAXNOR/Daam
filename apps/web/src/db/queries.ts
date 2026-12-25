import { and, asc, desc, eq, gt, gte, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import type {
	FulfillmentType,
	MarketplaceVertical,
	MiniVerdict,
	PriceSnapshotPoint,
	ProductAttributes,
	ProductDetailResponse,
	ProductIntelligenceHistoryPoint,
	ProductIntelligenceResponse,
	ProductRow,
	ProductSignals,
	ProductVerdict,
	TimeframeKey,
} from "@daam/contracts";
import { db } from "./index";
import { platforms, priceHistory, products, sellers } from "./schema";

const productIngestionLocks = new Map<string, Promise<void>>();

export async function withProductIngestionLocks<T>(
	keys: string[],
	action: () => Promise<T>,
): Promise<T> {
	const uniqueKeys = [...new Set(keys)].sort();
	const acquired: Array<{ key: string; lock: Promise<void>; release: () => void }> = [];
	try {
		for (const key of uniqueKeys) {
			const previous = productIngestionLocks.get(key) ?? Promise.resolve();
			let release!: () => void;
			const lock = new Promise<void>((resolve) => {
				release = resolve;
			});
			productIngestionLocks.set(key, lock);
			acquired.push({ key, lock, release });
			await previous;
		}
		return await action();
	} finally {
		for (const { key, lock, release } of acquired.reverse()) {
			release();
			if (productIngestionLocks.get(key) === lock) {
				productIngestionLocks.delete(key);
			}
		}
	}
}

export async function upsertPlatform(name: string): Promise<number> {
	const [platform] = await db
		.insert(platforms)
		.values({ name })
		.onConflictDoUpdate({
			target: platforms.name,
			set: { name },
		})
		.returning({ id: platforms.id });

	if (!platform) {
		throw new Error(`Unable to resolve platform "${name}".`);
	}

	return platform.id;
}

export async function upsertSeller(platformSellerId: string, name: string): Promise<number> {
	const [seller] = await db
		.insert(sellers)
		.values({ platformSellerId, name })
		.onConflictDoUpdate({
			target: sellers.platformSellerId,
			set: { name },
		})
		.returning({ id: sellers.id });

	if (!seller) {
		throw new Error(`Unable to resolve seller "${platformSellerId}".`);
	}

	return seller.id;
}

export async function upsertProduct(
	platformId: number,
	productId: string,
	title: string,
	metadata: Pick<ProductSignals, "brand" | "categoryPath" | "imageUrl"> & {
		vertical?: MarketplaceVertical;
		attributes?: ProductAttributes | null;
	} = {},
): Promise<number> {
	const [product] = await db
		.insert(products)
		.values({
			platformId,
			productId,
			title,
			brand: metadata.brand ?? null,
			categoryPath: metadata.categoryPath ?? null,
			imageUrl: metadata.imageUrl ?? null,
			vertical: metadata.vertical ?? "ecommerce",
			attributes: metadata.attributes ?? null,
			lastSeenAt: new Date(),
		})
		.onConflictDoUpdate({
			target: [products.platformId, products.productId],
			set: {
				title,
				brand: metadata.brand ?? sql`${products.brand}`,
				categoryPath: metadata.categoryPath ?? sql`${products.categoryPath}`,
				imageUrl: metadata.imageUrl ?? sql`${products.imageUrl}`,
				...(metadata.vertical ? { vertical: metadata.vertical } : {}),
				...(metadata.attributes
					? {
							attributes: sql`CASE WHEN ${products.attributes} IS NULL THEN ${JSON.stringify(metadata.attributes)}::jsonb ELSE ${products.attributes} || ${JSON.stringify(metadata.attributes)}::jsonb END`,
						}
					: {}),
				lastSeenAt: new Date(),
			},
		})
		.returning({ id: products.id });

	if (!product) {
		throw new Error(`Unable to resolve product "${productId}".`);
	}

	return product.id;
}

function locationScopeCondition(locationKey: string | null | undefined) {
	return locationKey ? eq(priceHistory.locationKey, locationKey) : isNull(priceHistory.locationKey);
}

export async function findLatestPriceHistory(
	productId: number,
	locationKey?: string | null,
) {
	const [latest] = await db
		.select({
			id: priceHistory.id,
			sellerId: priceHistory.sellerId,
			dealPrice: priceHistory.dealPrice,
			mrp: priceHistory.mrp,
			inStock: priceHistory.inStock,
			sellerType: priceHistory.sellerType,
			buyBoxPrice: priceHistory.buyBoxPrice,
			listPrice: priceHistory.listPrice,
			couponDiscount: priceHistory.couponDiscount,
			shippingCost: priceHistory.shippingCost,
			isLightningDeal: priceHistory.isLightningDeal,
			sellerName: priceHistory.sellerName,
			fulfillmentType: priceHistory.fulfillmentType,
			newOfferCount: priceHistory.newOfferCount,
			lowestNewPrice: priceHistory.lowestNewPrice,
			salesRank: priceHistory.salesRank,
			rating: priceHistory.rating,
			reviewCount: priceHistory.reviewCount,
			locationKey: priceHistory.locationKey,
			recordedAt: priceHistory.recordedAt,
		})
		.from(priceHistory)
		.where(and(eq(priceHistory.productId, productId), locationScopeCondition(locationKey)))
		.orderBy(desc(priceHistory.recordedAt), desc(priceHistory.id))
		.limit(1);

	return latest ?? null;
}

export async function findLatestPriceHistories(productIds: number[]) {
	if (productIds.length === 0) {
		return [];
	}
	return db
		.selectDistinctOn([priceHistory.productId, priceHistory.locationKey], {
			id: priceHistory.id,
			productId: priceHistory.productId,
			sellerId: priceHistory.sellerId,
			dealPrice: priceHistory.dealPrice,
			mrp: priceHistory.mrp,
			inStock: priceHistory.inStock,
			sellerType: priceHistory.sellerType,
			buyBoxPrice: priceHistory.buyBoxPrice,
			listPrice: priceHistory.listPrice,
			couponDiscount: priceHistory.couponDiscount,
			shippingCost: priceHistory.shippingCost,
			isLightningDeal: priceHistory.isLightningDeal,
			sellerName: priceHistory.sellerName,
			fulfillmentType: priceHistory.fulfillmentType,
			newOfferCount: priceHistory.newOfferCount,
			lowestNewPrice: priceHistory.lowestNewPrice,
			salesRank: priceHistory.salesRank,
			rating: priceHistory.rating,
			reviewCount: priceHistory.reviewCount,
			locationKey: priceHistory.locationKey,
			recordedAt: priceHistory.recordedAt,
		})
		.from(priceHistory)
		.where(inArray(priceHistory.productId, productIds))
		.orderBy(
			priceHistory.productId,
			priceHistory.locationKey,
			desc(priceHistory.recordedAt),
			desc(priceHistory.id),
		);
}

type PriceHistorySnapshotInput = {
	dealPrice: number;
	mrp?: number | null;
	listPrice?: number | null;
	couponDiscount?: number | null;
	inStock: boolean;
	sellerId?: number;
	sellerName?: string | null;
	fulfillmentType?: FulfillmentType | null;
};

type PriceHistorySnapshotDecision = "insert" | "skip" | "anomaly";
type LatestPriceHistory = NonNullable<Awaited<ReturnType<typeof findLatestPriceHistory>>>;

const MAX_ACCEPTED_PRICE_DROP_BY_VERTICAL: Record<MarketplaceVertical, number> = {
	ecommerce: 0.15,
	quick_commerce: 0.4,
	pharma: 0.35,
	lab_test: 0.65,
};

export function getPriceHistorySnapshotDecision(
	latest: LatestPriceHistory | null | undefined,
	incoming: PriceHistorySnapshotInput,
	vertical: MarketplaceVertical = "ecommerce",
): PriceHistorySnapshotDecision {
	if (!latest) {
		return "insert";
	}

	const changed =
		latest.dealPrice !== incoming.dealPrice ||
		(incoming.mrp !== undefined && latest.mrp !== incoming.mrp) ||
		(incoming.listPrice !== undefined && latest.listPrice !== incoming.listPrice) ||
		(incoming.couponDiscount !== undefined &&
			latest.couponDiscount !== incoming.couponDiscount) ||
		latest.inStock !== incoming.inStock ||
		(incoming.sellerId !== undefined && latest.sellerId !== incoming.sellerId) ||
		(incoming.sellerName !== undefined && latest.sellerName !== incoming.sellerName) ||
		(incoming.fulfillmentType !== undefined &&
			latest.fulfillmentType !== incoming.fulfillmentType);
	if (!changed) {
		return "skip";
	}

	const priceDrop = (latest.dealPrice - incoming.dealPrice) / latest.dealPrice;
	return priceDrop > MAX_ACCEPTED_PRICE_DROP_BY_VERTICAL[vertical] ? "anomaly" : "insert";
}

export async function updateLatestPriceHistory(
	id: number,
	values: {
		dealPrice: number;
		inStock: boolean;
		sellerType: "platform" | "third_party" | "unknown";
		buyBoxPrice: number | null;
		listPrice: number | null;
		couponDiscount: number | null;
		shippingCost: number | null;
		isLightningDeal: boolean | null;
		sellerName: string | null;
		fulfillmentType: FulfillmentType | null;
		newOfferCount: number | null;
		lowestNewPrice: number | null;
		salesRank: number | null;
		rating: number | null;
		reviewCount: number | null;
	},
): Promise<void> {
	await db.update(priceHistory).set(values).where(eq(priceHistory.id, id));
}

export async function getDailyExportData() {
	const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

	return db
		.select({
			productId: products.productId,
			platform: platforms.name,
			title: products.title,
			dealPrice: priceHistory.dealPrice,
			mrp: priceHistory.mrp,
			platformSellerId: sellers.platformSellerId,
			recordedAt: priceHistory.recordedAt,
		})
		.from(priceHistory)
		.innerJoin(products, eq(priceHistory.productId, products.id))
		.innerJoin(platforms, eq(products.platformId, platforms.id))
		.innerJoin(sellers, eq(priceHistory.sellerId, sellers.id))
		.where(gt(priceHistory.recordedAt, since));
}

const HISTORY_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
const RECENT_SPIKE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const PRICE_DEVIATION_RATIO = 0.1;

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);

	return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function createVerdict(
	history: ProductIntelligenceHistoryPoint[],
	medianPrice: number,
): ProductVerdict {
	const current = history[history.length - 1];

	if (history.length === 1) {
		return { code: "tracking_started", label: "Tracking Started", tone: "neutral" };
	}

	const elapsedMs = Date.parse(current.timestamp) - Date.parse(history[0].timestamp);
	if (history.length < 6 && elapsedMs < 7 * 24 * 60 * 60 * 1000) {
		const minPrice = history.reduce(
			(minimum, point) => Math.min(minimum, point.effectivePrice),
			Infinity,
		);
		const maxPrice = history.reduce(
			(maximum, point) => Math.max(maximum, point.effectivePrice),
			-Infinity,
		);
		const isLowest = current.effectivePrice === minPrice;
		const isHighest = current.effectivePrice === maxPrice;

		if (isLowest && !isHighest) {
			return { code: "lowest_seen", label: "Lowest Seen", tone: "positive" };
		}
		if (isHighest && !isLowest) {
			return { code: "highest_seen", label: "Highest Seen", tone: "warning" };
		}
		return { code: "steady", label: "Steady", tone: "neutral" };
	}

	const recentCutoff = Date.parse(current.timestamp) - RECENT_SPIKE_WINDOW_MS;
	const recentHigh = history.reduce(
		(maximum, point) =>
			Date.parse(point.timestamp) >= recentCutoff
				? Math.max(maximum, point.effectivePrice)
				: maximum,
		-Infinity,
	);
	const previousMrps = history
		.slice(0, -1)
		.flatMap((point) => (point.mrp === undefined ? [] : [point.mrp]));
	const previousMedianMrp = previousMrps.length > 0 ? median(previousMrps) : null;
	const mrpWasBumped =
		current.mrp !== undefined &&
		previousMedianMrp !== null &&
		current.mrp >= previousMedianMrp * (1 + PRICE_DEVIATION_RATIO);

	if (
		current.effectivePrice >= medianPrice * (1 + PRICE_DEVIATION_RATIO) ||
		recentHigh >= medianPrice * (1 + PRICE_DEVIATION_RATIO) ||
		mrpWasBumped
	) {
		return { code: "inflated", label: "List Price Inflated", tone: "negative" };
	}

	if (current.effectivePrice <= medianPrice * (1 - PRICE_DEVIATION_RATIO)) {
		return { code: "true_deal", label: "True Deal", tone: "positive" };
	}

	return { code: "fair_price", label: "Fair Price", tone: "neutral" };
}

export async function getMiniVerdicts(
	platformName: string,
	productIds: string[],
	locationKey?: string | null,
): Promise<Record<string, MiniVerdict>> {
	const uniqueProductIds = [...new Set(productIds)];
	const verdicts = new Map<string, MiniVerdict>();
	if (uniqueProductIds.length === 0) {
		return {};
	}

	const since = new Date(Date.now() - HISTORY_WINDOW_MS);
	const rows = await db
		.select({
			productId: products.productId,
			dealPrice: priceHistory.dealPrice,
			mrp: priceHistory.mrp,
			inStock: priceHistory.inStock,
			recordedAt: priceHistory.recordedAt,
		})
		.from(products)
		.innerJoin(platforms, eq(products.platformId, platforms.id))
		.leftJoin(
			priceHistory,
			and(
				eq(priceHistory.productId, products.id),
				gte(priceHistory.recordedAt, since),
				locationScopeCondition(locationKey),
			),
		)
		.where(
			and(
				eq(platforms.name, platformName),
				inArray(products.productId, uniqueProductIds),
			),
		)
		.orderBy(asc(products.productId), asc(priceHistory.recordedAt), asc(priceHistory.id));

	const historyByProduct = new Map<
		string,
		{
			history: ProductIntelligenceHistoryPoint[];
			availableHistory: ProductIntelligenceHistoryPoint[];
		}
	>();
	for (const productId of uniqueProductIds) {
		historyByProduct.set(productId, { history: [], availableHistory: [] });
	}
	for (const row of rows) {
		if (row.dealPrice === null || row.recordedAt === null) {
			continue;
		}

		const productHistory = historyByProduct.get(row.productId);
		if (!productHistory) {
			continue;
		}
		const point: ProductIntelligenceHistoryPoint = {
			timestamp: row.recordedAt.toISOString(),
			effectivePrice: row.dealPrice,
			...(row.mrp === null ? {} : { mrp: row.mrp }),
		};
		productHistory.history.push(point);
		if (row.inStock) {
			productHistory.availableHistory.push(point);
		}
	}

	for (const [productId, productHistory] of historyByProduct) {
		const statsHistory =
			productHistory.availableHistory.length > 0
				? productHistory.availableHistory
				: productHistory.history;
		if (statsHistory.length === 0) {
			verdicts.set(productId, {
				code: "tracking_started",
				label: "Tracking Started",
				tone: "neutral",
				medianPrice: null,
			});
			continue;
		}

		const medianPrice = median(statsHistory.map((point) => point.effectivePrice));
		const verdict: ProductVerdict =
			productHistory.availableHistory.length > 0
				? createVerdict(productHistory.availableHistory, medianPrice)
				: { code: "tracking_started", label: "Tracking Started", tone: "neutral" };
		verdicts.set(productId, { ...verdict, medianPrice });
	}

	return Object.fromEntries(verdicts);
}

export async function getProductIntelligence(
	platformName: string,
	productId: string,
	locationKey?: string | null,
): Promise<ProductIntelligenceResponse | null> {
	const since = new Date(Date.now() - HISTORY_WINDOW_MS);
	const rows = await db
		.select({
			brand: products.brand,
			categoryPath: products.categoryPath,
			imageUrl: products.imageUrl,
			historyId: priceHistory.id,
			dealPrice: priceHistory.dealPrice,
			mrp: priceHistory.mrp,
			inStock: priceHistory.inStock,
			buyBoxPrice: priceHistory.buyBoxPrice,
			listPrice: priceHistory.listPrice,
			couponDiscount: priceHistory.couponDiscount,
			shippingCost: priceHistory.shippingCost,
			isLightningDeal: priceHistory.isLightningDeal,
			sellerName: priceHistory.sellerName,
			fulfillmentType: priceHistory.fulfillmentType,
			newOfferCount: priceHistory.newOfferCount,
			lowestNewPrice: priceHistory.lowestNewPrice,
			salesRank: priceHistory.salesRank,
			rating: priceHistory.rating,
			reviewCount: priceHistory.reviewCount,
			recordedAt: priceHistory.recordedAt,
		})
		.from(products)
		.innerJoin(platforms, eq(products.platformId, platforms.id))
		.leftJoin(
			priceHistory,
			and(
				eq(priceHistory.productId, products.id),
				gte(priceHistory.recordedAt, since),
				locationScopeCondition(locationKey),
			),
		)
		.where(and(eq(platforms.name, platformName), eq(products.productId, productId)))
		.orderBy(asc(priceHistory.recordedAt), asc(priceHistory.id));

	const toHistoryPoint = (row: (typeof rows)[number]): ProductIntelligenceHistoryPoint | null => {
		if (row.historyId === null || row.recordedAt === null || row.dealPrice === null) {
			return null;
		}

		return {
			timestamp: row.recordedAt.toISOString(),
			effectivePrice: row.dealPrice,
			...(row.mrp === null ? {} : { mrp: row.mrp }),
		};
	};
	const history: ProductIntelligenceHistoryPoint[] = rows.flatMap((row) => {
		const point = toHistoryPoint(row);
		return point ? [point] : [];
	});

	if (history.length === 0) {
		return null;
	}

	const availableHistory = rows.flatMap((row) => {
		if (!row.inStock) {
			return [];
		}
		const point = toHistoryPoint(row);
		return point ? [point] : [];
	});
	const statsHistory = availableHistory.length > 0 ? availableHistory : history;
	const prices = statsHistory.map((point) => point.effectivePrice);
	const latestRow = [...rows].reverse().find((row) => row.historyId !== null);
	const medianPrice = median(prices);
	const verdict =
		availableHistory.length > 0
			? createVerdict(availableHistory, medianPrice)
			: ({ code: "tracking_started", label: "Tracking Started", tone: "neutral" } as const);

	return {
		brand: latestRow?.brand ?? null,
		categoryPath: latestRow?.categoryPath ?? null,
		imageUrl: latestRow?.imageUrl ?? null,
		buyBoxPrice: latestRow?.buyBoxPrice ?? latestRow?.dealPrice ?? null,
		listPrice: latestRow?.listPrice ?? latestRow?.mrp ?? null,
		couponDiscount: latestRow?.couponDiscount ?? null,
		shippingCost: latestRow?.shippingCost ?? null,
		isLightningDeal: latestRow?.isLightningDeal ?? undefined,
		sellerName: latestRow?.sellerName ?? null,
		fulfillmentType: latestRow?.fulfillmentType ?? undefined,
		newOfferCount: latestRow?.newOfferCount ?? null,
		lowestNewPrice: latestRow?.lowestNewPrice ?? null,
		salesRank: latestRow?.salesRank ?? null,
		rating: latestRow?.rating ?? null,
		reviewCount: latestRow?.reviewCount ?? null,
		verdict,
		stats: {
			currentPrice: statsHistory[statsHistory.length - 1].effectivePrice,
			minPrice: prices.reduce((minimum, price) => Math.min(minimum, price), Infinity),
			maxPrice: prices.reduce((maximum, price) => Math.max(maximum, price), -Infinity),
			medianPrice,
			dataPoints: history.length,
		},
		history,
	};
}

export async function insertPriceHistory(values: {
	productId: number;
	sellerId: number;
	dealPrice: number;
	mrp: number | null;
	inStock: boolean;
	sellerType: "platform" | "third_party" | "unknown";
	buyBoxPrice: number | null;
	listPrice: number | null;
	couponDiscount: number | null;
	shippingCost: number | null;
	isLightningDeal: boolean | null;
	sellerName: string | null;
	fulfillmentType: FulfillmentType | null;
	newOfferCount: number | null;
	lowestNewPrice: number | null;
	salesRank: number | null;
	rating: number | null;
	reviewCount: number | null;
	locationKey?: string | null;
}): Promise<void> {
	await db.insert(priceHistory).values({
		...values,
		locationKey: values.locationKey ?? null,
	});
}

export async function resolveSeller(
	sellerId: string | null | undefined,
	sellerName: string | null | undefined,
): Promise<number> {
	const normalizedSellerId = sellerId?.trim();

	return upsertSeller(
		normalizedSellerId || "unknown",
		normalizedSellerId ? sellerName?.trim() || "Unknown" : "Unknown",
	);
}

const PLATFORM_DISPLAY_NAMES: Record<string, string> = {
	amazon_in: "Amazon",
	amazon_us: "Amazon",
	flipkart: "Flipkart",
	blinkit: "Blinkit",
	zepto: "Zepto",
	swiggy_instamart: "Swiggy Instamart",
	instamart: "Swiggy Instamart",
	bigbasket: "BigBasket",
	tata_1mg: "Tata 1mg",
	pharmeasy: "PharmEasy",
	truemeds: "Truemeds",
	netmeds: "Netmeds",
	orange_health: "OrangeLabs",
	walmart: "Walmart",
	target: "Target",
};

const VERTICAL_TO_CATEGORY: Record<MarketplaceVertical, string> = {
	ecommerce: "E-commerce",
	quick_commerce: "Quick Commerce",
	pharma: "Pharma",
	lab_test: "Lab Tests",
};

function formatMarketplaceDisplay(platformName: string): string {
	return PLATFORM_DISPLAY_NAMES[platformName] ?? platformName;
}

function resolveCatalogCategory(
	vertical: MarketplaceVertical,
	categoryPath: string[] | null,
): string {
	if (categoryPath && categoryPath.length > 0 && categoryPath[0]) {
		return categoryPath[0];
	}
	return VERTICAL_TO_CATEGORY[vertical] ?? "E-commerce";
}

function buildCanonicalKey(title: string, brand: string | null): string {
	const base = `${brand ?? ""} ${title}`.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
	return base.split(/\s+/).slice(0, 5).join("-");
}

export interface SearchCatalogFilters {
	q?: string | null;
	category?: string | null;
	asin?: string | null;
	marketplace?: string | null;
}

export async function searchCatalogProducts(
	filters: SearchCatalogFilters = {},
): Promise<ProductRow[]> {
	const conditions = [];

	if (filters.q?.trim()) {
		const pattern = `%${filters.q.trim()}%`;
		conditions.push(
			or(
				ilike(products.title, pattern),
				ilike(products.brand, pattern),
				ilike(products.productId, pattern),
			),
		);
	}

	if (filters.asin?.trim()) {
		conditions.push(eq(products.productId, filters.asin.trim()));
	}

	if (filters.marketplace?.trim()) {
		const target = filters.marketplace.trim().toLowerCase();
		const matchingPlatformKeys = Object.entries(PLATFORM_DISPLAY_NAMES)
			.filter(([, display]) => display.toLowerCase() === target)
			.map(([key]) => key);
		const candidates = [...new Set([target, ...matchingPlatformKeys])];
		conditions.push(inArray(platforms.name, candidates));
	}

	if (filters.category?.trim() && filters.category.trim().toLowerCase() !== "all shopping") {
		const cat = filters.category.trim().toLowerCase();
		const verticalMap: Record<string, MarketplaceVertical> = {
			"e-commerce": "ecommerce",
			ecommerce: "ecommerce",
			"quick commerce": "quick_commerce",
			quick_commerce: "quick_commerce",
			pharma: "pharma",
			"lab tests": "lab_test",
			lab_test: "lab_test",
		};
		const matchedVertical = verticalMap[cat];
		if (matchedVertical) {
			conditions.push(eq(products.vertical, matchedVertical));
		}
	}

	const rows = await db
		.select({
			id: products.id,
			productId: products.productId,
			title: products.title,
			brand: products.brand,
			categoryPath: products.categoryPath,
			imageUrl: products.imageUrl,
			productUrl: products.productUrl,
			vertical: products.vertical,
			lastSeenAt: products.lastSeenAt,
			platformName: platforms.name,
		})
		.from(products)
		.innerJoin(platforms, eq(products.platformId, platforms.id))
		.where(conditions.length > 0 ? and(...conditions) : undefined)
		.orderBy(desc(products.lastSeenAt))
		.limit(60);

	if (rows.length === 0) {
		return [];
	}

	const productIds = rows.map((row) => row.id);
	const latestHistoryRows = await db
		.select({
			productId: priceHistory.productId,
			dealPrice: priceHistory.dealPrice,
			mrp: priceHistory.mrp,
			deliveryEta: priceHistory.deliveryEta,
			inStock: priceHistory.inStock,
			recordedAt: priceHistory.recordedAt,
		})
		.from(priceHistory)
		.where(inArray(priceHistory.productId, productIds))
		.orderBy(desc(priceHistory.recordedAt));

	const latestByProduct = new Map<number, (typeof latestHistoryRows)[number]>();
	for (const entry of latestHistoryRows) {
		if (!latestByProduct.has(entry.productId)) {
			latestByProduct.set(entry.productId, entry);
		}
	}

	return rows.flatMap((row): ProductRow[] => {
		const latest = latestByProduct.get(row.id);
		if (!latest) {
			return [];
		}
		return [
			{
				id: row.id,
				asin_or_sku: row.productId,
				title: row.title,
				brand: row.brand,
				category: resolveCatalogCategory(row.vertical, row.categoryPath),
				image_url: row.imageUrl,
				marketplace: formatMarketplaceDisplay(row.platformName),
				current_price: latest.dealPrice,
				mrp: latest.mrp,
				delivery_eta: latest.deliveryEta,
				in_stock: latest.inStock,
				product_url: row.productUrl,
				updated_at: (latest.recordedAt ?? row.lastSeenAt).toISOString(),
			},
		];
	});
}

export async function getCatalogProductDetail(
	asinOrId: string,
): Promise<ProductDetailResponse | null> {
	const numericId = /^\d+$/.test(asinOrId) ? Number.parseInt(asinOrId, 10) : null;

	const matchedRows = await db
		.select({
			id: products.id,
			productId: products.productId,
			title: products.title,
			brand: products.brand,
			categoryPath: products.categoryPath,
			imageUrl: products.imageUrl,
			productUrl: products.productUrl,
			vertical: products.vertical,
			lastSeenAt: products.lastSeenAt,
			platformName: platforms.name,
		})
		.from(products)
		.innerJoin(platforms, eq(products.platformId, platforms.id))
		.where(
			numericId !== null
				? or(eq(products.id, numericId), eq(products.productId, asinOrId))
				: eq(products.productId, asinOrId),
		)
		.limit(1);

	const target = matchedRows[0];
	if (!target) {
		return null;
	}

	const allMatching = await searchCatalogProducts({ asin: target.productId });
	const primary = allMatching.find((item) => item.id === target.id) ?? allMatching[0];
	if (!primary) {
		return null;
	}

	const comparisonIds = allMatching.map((item) => item.id);
	const historyRows = await db
		.select({
			id: priceHistory.id,
			productId: priceHistory.productId,
			dealPrice: priceHistory.dealPrice,
			recordedAt: priceHistory.recordedAt,
		})
		.from(priceHistory)
		.where(inArray(priceHistory.productId, comparisonIds))
		.orderBy(asc(priceHistory.recordedAt));

	const marketplaceByProductId = new Map<number, string>(
		allMatching.map((item) => [item.id, item.marketplace]),
	);

	const byMarketplace: Record<string, PriceSnapshotPoint[]> = {};
	for (const row of historyRows) {
		const market = marketplaceByProductId.get(row.productId) ?? primary.marketplace;
		if (!byMarketplace[market]) {
			byMarketplace[market] = [];
		}
		byMarketplace[market].push({
			id: row.id,
			price: row.dealPrice,
			captured_at: row.recordedAt.toISOString(),
		});
	}

	const nowMs = Date.now();
	const timeframeDays: Record<TimeframeKey, number> = {
		"1M": 30,
		"3M": 90,
		"6M": 180,
		"1Y": 365,
	};
	const timeframes = (Object.keys(timeframeDays) as TimeframeKey[]).reduce(
		(acc, key) => {
			const cutoff = nowMs - timeframeDays[key] * 24 * 60 * 60 * 1000;
			const filtered: Record<string, PriceSnapshotPoint[]> = {};
			for (const [market, points] of Object.entries(byMarketplace)) {
				const slice = points.filter((p) => Date.parse(p.captured_at) >= cutoff);
				filtered[market] = slice.length > 0 ? slice : points.slice(-1);
			}
			acc[key] = filtered;
			return acc;
		},
		{} as Record<TimeframeKey, Record<string, PriceSnapshotPoint[]>>,
	);

	const allPrices = allMatching.map((item) => item.current_price);
	const lowestRow = [...allMatching].sort((a, b) => a.current_price - b.current_price)[0];
	const highestPrice = Math.max(...allPrices);
	const averagePrice = Math.round(
		allPrices.reduce((sum, price) => sum + price, 0) / allPrices.length,
	);

	return {
		product: primary,
		canonicalKey: buildCanonicalKey(primary.title, primary.brand),
		comparisons: allMatching,
		priceHistory: {
			byMarketplace,
			timeframes,
		},
		stats: {
			lowestPrice: lowestRow.current_price,
			highestPrice,
			averagePrice,
			lowestMarketplace: lowestRow.marketplace,
			storeCount: allMatching.length,
			snapshotCount: historyRows.length,
		},
	};
}
