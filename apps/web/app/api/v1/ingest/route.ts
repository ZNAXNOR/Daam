import {
	getVerticalForPlatform,
	type IngestionResponse,
	ProductPayloadSchema,
	type SourceConfidence,
	validateProductPayload,
} from "@daam/contracts";
import {
	evaluateOrRecordQuarantine,
	find30DayPriceBaseline,
	findLatestPriceHistory,
	getPriceHistorySnapshotDecision,
	insertPriceHistory,
	resolveSeller,
	sanitizeAndValidatePriceInput,
	upsertPlatform,
	upsertProduct,
	withProductIngestionLocks,
} from "@/src/db/queries";
import { deriveReporterHash } from "@/src/api/reporterHash";
import { isRateLimited } from "@/src/api/rateLimiter";
import { logger } from "@/src/logger";

function response(
	productId: string,
	action: IngestionResponse["action"],
	status = 200,
	extra: Pick<IngestionResponse, "status" | "reason"> = {},
): Response {
	return Response.json(
		{
			success: status < 400,
			action,
			productId,
			...extra,
		} satisfies IngestionResponse,
		{ status },
	);
}

function resolveSourceConfidence(
	explicit: SourceConfidence | undefined,
	extractionMethod: "ld_json" | "main_state" | "dom_selector",
): SourceConfidence {
	if (explicit) return explicit;
	return extractionMethod === "dom_selector" ? "pdp_dom" : "pdp_json";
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
	const rawMrp =
		payload.mrp !== undefined
			? payload.mrp
			: payload.listPrice !== undefined
				? payload.listPrice
				: null;
	const sanitized = sanitizeAndValidatePriceInput(payload.dealPrice, rawMrp);
	if (!sanitized.valid) {
		return Response.json(
			{
				success: false,
				action: "REJECTED_ANOMALY",
				status: "rejected",
				reason: sanitized.reason,
				productId: payload.productId,
			} satisfies IngestionResponse,
			{ status: 422 },
		);
	}

	const vertical = getVerticalForPlatform(payload.platform);
	const sourceConfidence = resolveSourceConfidence(
		payload.sourceConfidence,
		payload.extractionMethod,
	);
	const now = new Date();
	const reporterHash = deriveReporterHash(request, now);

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
					payload.mrp !== undefined || payload.listPrice !== undefined
						? sanitized.mrp
						: latest?.mrp !== undefined && latest.mrp !== null && latest.mrp < sanitized.dealPrice
							? null
							: (latest?.mrp ?? null);
				const listPrice =
					payload.listPrice !== undefined
						? (payload.listPrice !== null && payload.listPrice < sanitized.dealPrice
							? null
							: payload.listPrice)
						: payload.mrp !== undefined
							? sanitized.mrp
							: latest?.listPrice !== undefined &&
								  latest.listPrice !== null &&
								  latest.listPrice < sanitized.dealPrice
								? null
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

				const baseline =
					latest && sanitized.dealPrice < latest.dealPrice
						? await find30DayPriceBaseline(productId, locationKey, now)
						: { median30d: null, snapshotCount30d: 0 };

				const decision = getPriceHistorySnapshotDecision(
					latest,
					{
						dealPrice: sanitized.dealPrice,
						mrp,
						listPrice,
						couponDiscount,
						inStock: payload.inStock,
						sellerId,
						sellerName,
						fulfillmentType,
						sourceConfidence,
					},
					vertical,
					{
						now,
						median30d: baseline.median30d,
						snapshotCount30d: baseline.snapshotCount30d,
					},
				);
				if (decision === "skip") {
					return response(payload.productId, "SKIPPED_DEDUPLICATED", 200, {
						status: "debounced",
					});
				}

				let isPromoted = false;
				if (decision === "quarantine") {
					const quarantineResult = await evaluateOrRecordQuarantine({
						productId,
						locationKey,
						dealPrice: sanitized.dealPrice,
						mrp,
						sourceConfidence,
						reporterHash,
						now,
					});
					if (quarantineResult.outcome === "quarantined") {
						return response(payload.productId, "QUARANTINED_PRICE_CHANGE", 202, {
							status: "quarantined",
							reason: "awaiting_quorum",
						});
					}
					isPromoted = true;
				}

				await insertPriceHistory({
					productId,
					sellerId,
					dealPrice: sanitized.dealPrice,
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
					sourceConfidence,
				});

				return response(
					payload.productId,
					isPromoted ? "PROMOTED_PRICE_CHANGE" : "INSERTED_PRICE_CHANGE",
					200,
					{ status: isPromoted ? "promoted" : "inserted" },
				);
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
