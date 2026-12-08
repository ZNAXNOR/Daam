import {
	BatchIngestRequestSchema,
	ProductIngestItemSchema,
	type BatchIngestResponse,
	type ProductIngestItem,
} from "@daam/contracts";
import {
	findLatestPriceHistory,
	getPriceHistorySnapshotDecision,
	getMiniVerdicts,
	insertPriceHistory,
	resolveSeller,
	upsertPlatform,
	upsertProduct,
} from "@/src/db/queries";
import { isRateLimited } from "@/src/api/rateLimiter";
import { logger } from "@/src/logger";

function isPriceValid(item: ProductIngestItem): item is ProductIngestItem & {
	dealPrice: number;
} {
	return (
		typeof item.dealPrice === "number" &&
		Number.isFinite(item.dealPrice) &&
		Number.isInteger(item.dealPrice) &&
		item.dealPrice > 0 &&
		(item.mrp === undefined ||
			item.mrp === null ||
			(Number.isFinite(item.mrp) &&
				Number.isInteger(item.mrp) &&
				item.mrp > 0 &&
				item.dealPrice <= item.mrp * 1.05))
	);
}

function isRateLimitedResponse(): Response {
	return Response.json(
		{ success: false, error: "Too many ingestion requests. Try again shortly." },
		{ status: 429 },
	);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function ingestItem(
	platformId: number,
	sellerId: number,
	item: ProductIngestItem,
): Promise<boolean> {
	const productId = await upsertProduct(platformId, item.productId, item.title, {
		imageUrl: item.imageUrl,
	});

	if (!isPriceValid(item)) {
		return false;
	}

	const latest = await findLatestPriceHistory(productId);
	const mrp = item.mrp ?? null;
	const decision = getPriceHistorySnapshotDecision(latest, {
		dealPrice: item.dealPrice,
		listPrice: item.mrp,
		inStock: item.inStock,
		sellerName: item.sellerName,
	});
	if (decision !== "insert") {
		return false;
	}

	await insertPriceHistory({
		productId,
		sellerId,
		dealPrice: item.dealPrice,
		mrp,
		inStock: item.inStock,
		sellerType: "unknown",
		buyBoxPrice: item.dealPrice,
		listPrice: mrp,
		couponDiscount: null,
		shippingCost: null,
		isLightningDeal: null,
		sellerName: item.sellerName ?? null,
		fulfillmentType: null,
		newOfferCount: null,
		lowestNewPrice: null,
		salesRank: null,
		rating: null,
		reviewCount: null,
	});
	return true;
}

export async function POST(request: Request): Promise<Response> {
	if (isRateLimited(request)) {
		return isRateLimitedResponse();
	}

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return Response.json(
			{ success: false, error: "Request body must be valid JSON." },
			{ status: 400 },
		);
	}

	if (!isRecord(body)) {
		return Response.json(
			{ success: false, error: "Request body is not a valid BatchIngestRequest." },
			{ status: 422 },
		);
	}

	const parsedPlatform = BatchIngestRequestSchema.shape.platform.safeParse(body.platform);
	if (!parsedPlatform.success || !Array.isArray(body.items)) {
		return Response.json(
			{ success: false, error: "Request body is not a valid BatchIngestRequest." },
			{ status: 422 },
		);
	}
	if (body.items.length > 60) {
		return Response.json(
			{ success: false, error: "A batch may contain at most 60 items." },
			{ status: 413 },
		);
	}

	const platform = parsedPlatform.data;
	const items: ProductIngestItem[] = [];
	let skippedCount = 0;
	for (const rawItem of body.items) {
		const parsedItem = ProductIngestItemSchema.safeParse(rawItem);
		if (!parsedItem.success || !isPriceValid(parsedItem.data)) {
			skippedCount += 1;
			continue;
		}
		items.push(parsedItem.data);
	}

	if (items.length === 0) {
		return Response.json({
			ingestedCount: 0,
			skippedCount,
			verdicts: {},
		} satisfies BatchIngestResponse);
	}

	try {
		const platformId = await upsertPlatform(platform);
		const sellerId = await resolveSeller(undefined, undefined);
		const seenProductIds = new Set<string>();
		let ingestedCount = 0;

		for (const item of items) {
			if (seenProductIds.has(item.productId)) {
				skippedCount += 1;
				continue;
			}
			seenProductIds.add(item.productId);
			if (await ingestItem(platformId, sellerId, item)) {
				ingestedCount += 1;
			} else {
				skippedCount += 1;
			}
		}

		const verdicts = await getMiniVerdicts(platform, [...seenProductIds]);
		return Response.json({
			ingestedCount,
			skippedCount,
			verdicts,
		} satisfies BatchIngestResponse);
	} catch {
		logger.dbConnectionFailed();
		return Response.json(
			{ success: false, error: "Unable to ingest batch payload." },
			{ status: 500 },
		);
	}
}
