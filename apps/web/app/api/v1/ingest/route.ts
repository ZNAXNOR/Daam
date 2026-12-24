import {
	getVerticalForPlatform,
	type IngestionResponse,
	ProductPayloadSchema,
	validateProductPayload,
} from "@daam/contracts";
import {
	findLatestPriceHistory,
	getPriceHistorySnapshotDecision,
	insertPriceHistory,
	resolveSeller,
	upsertPlatform,
	upsertProduct,
	withProductIngestionLocks,
} from "@/src/db/queries";
import { isRateLimited } from "@/src/api/rateLimiter";
import { logger } from "@/src/logger";

function response(
	productId: string,
	action: IngestionResponse["action"],
	status = 200,
): Response {
	return Response.json(
		{
			success: status < 400,
			action,
			productId,
		} satisfies IngestionResponse,
		{ status },
	);
}

export async function POST(request: Request): Promise<Response> {
	if (isRateLimited(request)) {
		return Response.json(
			{ success: false, error: "Too many ingestion requests. Try again shortly." },
			{ status: 429 },
		);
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

	const parsed = ProductPayloadSchema.safeParse(body);
	if (!parsed.success) {
		const validation = validateProductPayload(body);
		return Response.json(
			{
				success: false,
				error: "Payload validation failed.",
				details: validation.errors,
				issues: parsed.error.issues.map(({ path, message }) => ({
					path: path.join("."),
					message,
				})),
			},
			{ status: 422 },
		);
	}

	const payload = parsed.data;
	const vertical = getVerticalForPlatform(payload.platform);
	try {
		const platformId = await upsertPlatform(payload.platform);
		return await withProductIngestionLocks(
			[`${platformId}:${payload.productId}`],
			async () => {
				const productId = await upsertProduct(
					platformId,
					payload.productId,
					payload.title,
					{
						brand: payload.brand,
						categoryPath: payload.categoryPath,
						imageUrl: payload.imageUrl,
						vertical,
						attributes: payload.attributes,
					},
				);
				const locationKey = payload.locationKey ?? null;
				const latest = await findLatestPriceHistory(productId, locationKey);
				const hasSellerObservation =
					payload.sellerId !== undefined || payload.sellerName !== undefined;
				const sellerId =
					hasSellerObservation || !latest
						? await resolveSeller(payload.sellerId, payload.sellerName)
						: latest.sellerId;
				const mrp =
					payload.mrp !== undefined
						? payload.mrp
						: payload.listPrice !== undefined
							? payload.listPrice
							: (latest?.mrp ?? null);
				const listPrice =
					payload.listPrice !== undefined
						? payload.listPrice
						: payload.mrp !== undefined
							? payload.mrp
							: (latest?.listPrice ?? null);
				const couponDiscount =
					payload.couponDiscount === undefined
						? (latest?.couponDiscount ?? null)
						: payload.couponDiscount;
				const fulfillmentType =
					payload.fulfillmentType === undefined
						? (latest?.fulfillmentType ?? null)
						: payload.fulfillmentType;
				const sellerName =
					payload.sellerName === undefined
						? (latest?.sellerName ?? null)
						: payload.sellerName;
				const decision = getPriceHistorySnapshotDecision(
					latest,
					{
						dealPrice: payload.dealPrice,
						mrp,
						listPrice,
						couponDiscount,
						inStock: payload.inStock,
						sellerId,
						sellerName,
						fulfillmentType,
					},
					vertical,
				);
				if (decision === "skip") {
					return response(payload.productId, "SKIPPED_DEDUPLICATED");
				}
				if (decision === "anomaly") {
					return response(payload.productId, "REJECTED_ANOMALY", 406);
				}

				await insertPriceHistory({
					productId,
					sellerId,
					dealPrice: payload.dealPrice,
					mrp,
					inStock: payload.inStock,
					sellerType: payload.sellerType ?? latest?.sellerType ?? "unknown",
					buyBoxPrice: payload.buyBoxPrice === undefined
						? (latest?.buyBoxPrice ?? null)
						: payload.buyBoxPrice,
					listPrice,
					couponDiscount,
					shippingCost: payload.shippingCost === undefined
						? (latest?.shippingCost ?? null)
						: payload.shippingCost,
					isLightningDeal: payload.isLightningDeal ?? latest?.isLightningDeal ?? null,
					sellerName,
					fulfillmentType,
					newOfferCount: payload.newOfferCount === undefined
						? (latest?.newOfferCount ?? null)
						: payload.newOfferCount,
					lowestNewPrice: payload.lowestNewPrice === undefined
						? (latest?.lowestNewPrice ?? null)
						: payload.lowestNewPrice,
					salesRank: payload.salesRank === undefined
						? (latest?.salesRank ?? null)
						: payload.salesRank,
					rating: payload.rating === undefined
						? (latest?.rating ?? null)
						: payload.rating,
					reviewCount: payload.reviewCount === undefined
						? (latest?.reviewCount ?? null)
						: payload.reviewCount,
					locationKey,
				});

				return response(payload.productId, "INSERTED_PRICE_CHANGE");
			},
		);
	} catch {
		logger.dbConnectionFailed();
		return Response.json(
			{ success: false, error: "Unable to ingest product payload." },
			{ status: 500 },
		);
	}
}
