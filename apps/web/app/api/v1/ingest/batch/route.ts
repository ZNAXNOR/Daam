import {
	BATCH_ID_HEADER,
	BatchTelemetrySchema,
	BatchIngestRequestSchema,
	getVerticalForPlatform,
	INSTALL_ID_HEADER,
	InstallIdSchema,
	ProductIngestItemSchema,
} from "@daam/contracts";
import type { BatchIngestResponse, ProductIngestItem } from "@daam/contracts";
import { sql } from "drizzle-orm";
import { db } from "@/src/db";
import { isRateLimited } from "@/src/api/rateLimiter";
import { deriveReporterHash } from "@/src/api/reporterHash";
import {
	evaluateOrRecordQuarantine,
	find30DayPriceBaseline,
	findLatestPriceHistories,
	getMiniVerdicts,
	getPriceHistorySnapshotDecision,
	sanitizeAndValidatePriceInput,
	upsertPlatform,
	withProductIngestionLocks,
} from "@/src/db/queries";
import { priceHistory, products, sellers } from "@/src/db/schema";
import { logger } from "@/src/logger";
import { processBatchTelemetry } from "@/src/services/selfHeal";

const batchReplayCache = new Map<
	string,
	{ fingerprint: string; response: BatchIngestResponse; expiresAt: number }
>();
const BATCH_REPLAY_TTL_MS = 15 * 60 * 1_000;

function cacheBatchReplay(
	batchId: string,
	fingerprint: string,
	response: BatchIngestResponse,
): void {
	batchReplayCache.set(batchId, {
		fingerprint,
		response,
		expiresAt: Date.now() + BATCH_REPLAY_TTL_MS,
	});
	if (batchReplayCache.size > 10_000) {
		const firstKey = batchReplayCache.keys().next().value;
		if (firstKey) {
			batchReplayCache.delete(firstKey);
		}
	}
}

function isPriceValid(
	item: ProductIngestItem,
): item is ProductIngestItem & { dealPrice: number } {
	if (
		typeof item.dealPrice !== "number" ||
		!Number.isInteger(item.dealPrice) ||
		item.dealPrice <= 0
	) {
		return false;
	}
	const sanitized = sanitizeAndValidatePriceInput(item.dealPrice, item.mrp);
	if (!sanitized.valid) {
		return false;
	}
	if (
		item.couponDiscount !== undefined &&
		item.couponDiscount !== null &&
		item.couponDiscount > item.dealPrice
	) {
		return false;
	}
	return true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sellerKey(platform: string, name: string | null | undefined): string {
	const normalized = name?.trim().toLowerCase();
	return normalized ? `name:${platform}:${normalized}` : "unknown";
}

function sellerLabel(key: string, names: Map<string, string>): string {
	return names.get(key) ?? "Unknown";
}

export async function POST(request: Request): Promise<Response> {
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
	const vertical = getVerticalForPlatform(platform);
	let telemetry: ReturnType<typeof BatchTelemetrySchema.parse> | undefined;
	if (body.telemetry !== undefined) {
		const parsedTelemetry = BatchTelemetrySchema.safeParse(body.telemetry);
		if (!parsedTelemetry.success) {
			return Response.json(
				{ success: false, error: "Batch telemetry is invalid." },
				{ status: 422 },
			);
		}
		telemetry = parsedTelemetry.data;
	}
	if (body.items.length === 0 && !telemetry) {
		return Response.json(
			{ success: false, error: "Empty batches require telemetry." },
			{ status: 422 },
		);
	}
	const batchId = request.headers.get(BATCH_ID_HEADER)?.trim();
	const fingerprint = `${platform}:${JSON.stringify({
		items: body.items,
		telemetry,
	})}`;
	if (batchId) {
		let replay = batchReplayCache.get(batchId);
		if (replay && replay.expiresAt <= Date.now()) {
			batchReplayCache.delete(batchId);
			replay = undefined;
		}
		if (replay) {
			if (replay.fingerprint === fingerprint) {
				return Response.json(replay.response);
			}
			return Response.json(
				{ success: false, error: "Batch ID was reused for a different payload." },
				{ status: 409 },
			);
		}
	}
	if (isRateLimited(request)) {
		return Response.json(
			{ success: false, error: "Too many ingestion requests. Try again shortly." },
			{ status: 429 },
		);
	}

	let requestedSnapshot: BatchIngestResponse["requestedSnapshot"];
	if (telemetry) {
		try {
			const installId = InstallIdSchema.safeParse(request.headers.get(INSTALL_ID_HEADER));
			requestedSnapshot = await processBatchTelemetry(
				platform,
				telemetry,
				installId.success ? installId.data : null,
			);
		} catch {
			logger.selfHealTelemetryFailed();
		}
	}

	const items: Array<ProductIngestItem & { dealPrice: number }> = [];
	let skippedCount = 0;
	let rejectedCount = 0;
	for (const rawItem of body.items) {
		const parsedItem = ProductIngestItemSchema.safeParse(rawItem);
		if (!parsedItem.success || !isPriceValid(parsedItem.data)) {
			skippedCount += 1;
			rejectedCount += 1;
			continue;
		}
		items.push(parsedItem.data);
	}

	const uniqueItems: Array<ProductIngestItem & { dealPrice: number }> = [];
	const seenProductIds = new Set<string>();
	for (const item of items) {
		if (seenProductIds.has(item.productId)) {
			skippedCount += 1;
			continue;
		}
		seenProductIds.add(item.productId);
		uniqueItems.push(item);
	}

	if (uniqueItems.length === 0) {
		const response = {
			ingestedCount: 0,
			skippedCount,
			insertedCount: 0,
			debouncedCount: 0,
			promotedCount: 0,
			quarantinedCount: 0,
			rejectedCount,
			verdicts: {},
			...(requestedSnapshot ? { requestedSnapshot } : {}),
		} satisfies BatchIngestResponse;
		if (batchId) {
			cacheBatchReplay(batchId, fingerprint, response);
		}
		return Response.json(response);
	}

	const now = new Date();
	const reporterHash = deriveReporterHash(request, now);

	try {
		const platformId = await upsertPlatform(platform);
		const sellerNames = new Map<string, string>();
		sellerNames.set("unknown", "Unknown");
		for (const item of uniqueItems) {
			const key = sellerKey(platform, item.sellerName);
			if (item.sellerName?.trim()) {
				sellerNames.set(key, item.sellerName.trim());
			}
		}

		const sellerRows = [...sellerNames].map(([key, name]) => ({
			platformSellerId:
				key === "unknown" ? "unknown" : `batch:${key.slice("name:".length)}`,
			name,
		}));
		const upsertedSellers = await db
			.insert(sellers)
			.values(sellerRows)
			.onConflictDoUpdate({
				target: sellers.platformSellerId,
				set: { name: sql`excluded.name` },
			})
			.returning({
				id: sellers.id,
				platformSellerId: sellers.platformSellerId,
			});
		const sellerIds = new Map(
			upsertedSellers.map((seller) => [seller.platformSellerId, seller.id]),
		);
		const sellerIdForKey = (key: string): number | undefined =>
			sellerIds.get(key === "unknown" ? "unknown" : `batch:${key.slice("name:".length)}`);
		const unknownSellerId = sellerIdForKey("unknown");
		if (unknownSellerId === undefined) {
			throw new Error("Unable to resolve the batch fallback seller.");
		}

		const response = await withProductIngestionLocks(
			uniqueItems.map((item) => `${platformId}:${item.productId}`),
			async () => {
				const observedAt = new Date();
				const upsertedProducts = await db
					.insert(products)
					.values(
						uniqueItems.map((item) => ({
							platformId,
							productId: item.productId,
							title: item.title,
							imageUrl: item.imageUrl ?? null,
							vertical,
							attributes: item.attributes ?? null,
							lastSeenAt: observedAt,
						})),
					)
					.onConflictDoUpdate({
						target: [products.platformId, products.productId],
						set: {
							title: sql`excluded.title`,
							imageUrl: sql`coalesce(excluded.image_url, ${products.imageUrl})`,
							vertical: sql`excluded.vertical`,
							attributes: sql`CASE WHEN excluded.attributes IS NULL THEN ${products.attributes} WHEN ${products.attributes} IS NULL THEN excluded.attributes ELSE ${products.attributes} || excluded.attributes END`,
							lastSeenAt: observedAt,
						},
					})
					.returning({ id: products.id, productId: products.productId });
				const productIds = new Map(
					upsertedProducts.map((product) => [product.productId, product.id]),
				);
				if (productIds.size !== uniqueItems.length) {
					throw new Error("Unable to resolve all batch products.");
				}

				const latestRows = await findLatestPriceHistories([...productIds.values()]);
				const latestByScope = new Map(
					latestRows.map((row) => [`${row.productId}:${row.locationKey ?? ""}`, row]),
				);
				const changedRows: Array<{
					productId: number;
					sellerId: number;
					dealPrice: number;
					mrp: number | null;
					inStock: boolean;
					sellerType: "unknown";
					buyBoxPrice: number;
					listPrice: number | null;
					couponDiscount: number | null;
					shippingCost: number | null;
					isLightningDeal: boolean | null;
					sellerName: string | null;
					fulfillmentType: "amazon" | "fba" | "fbm" | "unknown" | null;
					newOfferCount: number | null;
					lowestNewPrice: number | null;
					salesRank: number | null;
					rating: number | null;
					reviewCount: number | null;
					locationKey: string | null;
					sourceConfidence: "pdp_json" | "pdp_dom" | "listing_card";
				}> = [];
				let insertedCount = 0;
				let debouncedCount = 0;
				let promotedCount = 0;
				let quarantinedCount = 0;

				for (const item of uniqueItems) {
					const dbProductId = productIds.get(item.productId);
					if (dbProductId === undefined) {
						throw new Error(`Unable to resolve batch product "${item.productId}".`);
					}
					const locationKey = item.locationKey ?? null;
					const latest = latestByScope.get(`${dbProductId}:${locationKey ?? ""}`) ?? null;
					const suppliedSellerKey = item.sellerName?.trim()
						? sellerKey(platform, item.sellerName)
						: null;
					const resolvedSellerId = suppliedSellerKey
						? sellerIdForKey(suppliedSellerKey)
						: (latest?.sellerId ?? unknownSellerId);
					if (resolvedSellerId === undefined) {
						throw new Error(`Unable to resolve seller for "${item.productId}".`);
					}
					const rawMrp =
						item.mrp === undefined
							? (latest?.mrp ?? null)
							: (item.mrp ?? null);
					const mrp =
						rawMrp !== null && rawMrp < item.dealPrice ? null : rawMrp;
					const rawListPrice =
						item.mrp === undefined
							? (latest?.listPrice ?? null)
							: (item.mrp ?? null);
					const listPrice =
						rawListPrice !== null && rawListPrice < item.dealPrice
							? null
							: rawListPrice;
					const couponDiscount =
						item.couponDiscount === undefined
							? (latest?.couponDiscount ?? null)
							: (item.couponDiscount ?? null);
					const sellerName = item.sellerName?.trim()
						? sellerLabel(suppliedSellerKey ?? "unknown", sellerNames)
						: (latest?.sellerName ?? null);
					const sourceConfidence =
						item.sourceConfidence ??
						(item.source === "pdp" ? "pdp_dom" : "listing_card");

					const baseline =
						latest && item.dealPrice < latest.dealPrice
							? await find30DayPriceBaseline(dbProductId, locationKey, now)
							: { median30d: null, snapshotCount30d: 0 };

					const decision = getPriceHistorySnapshotDecision(
						latest,
						{
							dealPrice: item.dealPrice,
							mrp,
							listPrice,
							couponDiscount,
							inStock: item.inStock,
							sellerId: resolvedSellerId,
							sellerName,
							fulfillmentType: latest?.fulfillmentType ?? null,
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
						skippedCount += 1;
						debouncedCount += 1;
						continue;
					}
					if (decision === "quarantine") {
						const quarantineResult = await evaluateOrRecordQuarantine({
							productId: dbProductId,
							locationKey,
							dealPrice: item.dealPrice,
							mrp,
							sourceConfidence,
							reporterHash,
							now,
						});
						if (quarantineResult.outcome === "quarantined") {
							skippedCount += 1;
							quarantinedCount += 1;
							continue;
						}
						promotedCount += 1;
					} else {
						insertedCount += 1;
					}

					changedRows.push({
						productId: dbProductId,
						sellerId: resolvedSellerId,
						dealPrice: item.dealPrice,
						mrp,
						inStock: item.inStock,
						sellerType: "unknown",
						buyBoxPrice: item.dealPrice,
						listPrice,
						couponDiscount,
						shippingCost: latest?.shippingCost ?? null,
						isLightningDeal: latest?.isLightningDeal ?? null,
						sellerName,
						fulfillmentType: latest?.fulfillmentType ?? null,
						newOfferCount: latest?.newOfferCount ?? null,
						lowestNewPrice: latest?.lowestNewPrice ?? null,
						salesRank: latest?.salesRank ?? null,
						rating: latest?.rating ?? null,
						reviewCount: latest?.reviewCount ?? null,
						locationKey,
						sourceConfidence,
					});
				}

				if (changedRows.length > 0) {
					await db.insert(priceHistory).values(changedRows);
				}

				const batchLocationKey =
					uniqueItems.find((item) => item.locationKey)?.locationKey ?? null;
				const verdicts = await getMiniVerdicts(
					platform,
					[...seenProductIds],
					batchLocationKey,
				);
				return {
					ingestedCount: insertedCount + promotedCount,
					skippedCount,
					insertedCount,
					debouncedCount,
					promotedCount,
					quarantinedCount,
					rejectedCount,
					verdicts,
					...(requestedSnapshot ? { requestedSnapshot } : {}),
				} satisfies BatchIngestResponse;
			},
		);

		if (batchId) {
			cacheBatchReplay(batchId, fingerprint, response);
		}
		const httpStatus =
			response.quarantinedCount &&
			response.quarantinedCount > 0 &&
			response.ingestedCount === 0
				? 202
				: 200;
		return Response.json(response, { status: httpStatus });
	} catch {
		logger.dbConnectionFailed();
		return Response.json(
			{ success: false, error: "Unable to ingest batch payload." },
			{ status: 500 },
		);
	}
}
