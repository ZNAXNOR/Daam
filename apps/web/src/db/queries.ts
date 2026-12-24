import { and, asc, desc, eq, gt, gte, inArray, isNull, sql } from "drizzle-orm";
import type {
	FulfillmentType,
	MarketplaceVertical,
	MiniVerdict,
	ProductAttributes,
	ProductIntelligenceHistoryPoint,
	ProductIntelligenceResponse,
	ProductSignals,
	ProductVerdict,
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
