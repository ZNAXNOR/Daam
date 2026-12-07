import {
	type IngestionResponse,
	type ProductPayload,
	validateProductPayload,
} from "@daam/contracts";
import {
	findLatestPriceHistory,
	getPriceHistorySnapshotDecision,
	insertPriceHistory,
	resolveSeller,
	upsertPlatform,
	upsertProduct,
} from "@/src/db/queries";
import { isRateLimited } from "@/src/api/rateLimiter";
import { logger } from "@/src/logger";

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isOptionalNullableNumber(value: Record<string, unknown>, key: string): boolean {
	const field = value[key];
	return (
		field === undefined ||
		field === null ||
		(typeof field === "number" && Number.isFinite(field))
	);
}

function isOptionalNullableString(value: Record<string, unknown>, key: string): boolean {
	const field = value[key];
	return field === undefined || field === null || typeof field === "string";
}

function isProductPayload(value: unknown): value is ProductPayload {
	if (!isRecord(value)) {
		return false;
	}

	return (
		typeof value.platform === "string" &&
		typeof value.productId === "string" &&
		typeof value.title === "string" &&
		typeof value.dealPrice === "number" &&
		typeof value.inStock === "boolean" &&
		typeof value.currency === "string" &&
		typeof value.extractionMethod === "string" &&
		typeof value.timestamp === "number" &&
		(value.mrp === undefined || typeof value.mrp === "number" || value.mrp === null) &&
		(value.sellerId === undefined ||
			typeof value.sellerId === "string" ||
			value.sellerId === null) &&
		(value.sellerName === undefined ||
			typeof value.sellerName === "string" ||
			value.sellerName === null) &&
		isOptionalNullableString(value, "brand") &&
		isOptionalNullableString(value, "imageUrl") &&
		(value.categoryPath === undefined ||
			value.categoryPath === null ||
			(Array.isArray(value.categoryPath) &&
				value.categoryPath.every((part) => typeof part === "string"))) &&
		[
			"buyBoxPrice",
			"listPrice",
			"couponDiscount",
			"shippingCost",
			"newOfferCount",
			"lowestNewPrice",
			"salesRank",
			"rating",
			"reviewCount",
		].every((key) => isOptionalNullableNumber(value, key)) &&
		(value.isLightningDeal === undefined || typeof value.isLightningDeal === "boolean") &&
		(value.fulfillmentType === undefined ||
			["amazon", "fba", "fbm", "unknown"].includes(String(value.fulfillmentType))) &&
		(value.sellerType === undefined ||
			value.sellerType === "platform" ||
			value.sellerType === "third_party" ||
			value.sellerType === "unknown")
	);
}

function response(productId: string, action: IngestionResponse["action"], status = 200): Response {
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

	if (!isProductPayload(body)) {
		return Response.json(
			{ success: false, error: "Request body is not a valid ProductPayload." },
			{ status: 400 },
		);
	}

	const payload = body;
	const validation = validateProductPayload(payload);
	if (!validation.valid) {
		return Response.json(
			{ success: false, error: "Payload validation failed.", details: validation.errors },
			{ status: 422 },
		);
	}

	try {
		const platformId = await upsertPlatform(payload.platform);
		const sellerId = await resolveSeller(payload.sellerId, payload.sellerName);
		const productId = await upsertProduct(platformId, payload.productId, payload.title, {
			brand: payload.brand,
			categoryPath: payload.categoryPath,
			imageUrl: payload.imageUrl,
		});
		const latest = await findLatestPriceHistory(productId);
		const mrp = payload.mrp ?? payload.listPrice ?? null;
		const listPrice = payload.listPrice !== undefined ? payload.listPrice : payload.mrp;
		const signals = {
			buyBoxPrice: payload.buyBoxPrice ?? null,
			listPrice: payload.listPrice ?? payload.mrp ?? null,
			couponDiscount: payload.couponDiscount ?? null,
			shippingCost: payload.shippingCost ?? null,
			isLightningDeal: payload.isLightningDeal ?? null,
			sellerName: payload.sellerName ?? null,
			fulfillmentType: payload.fulfillmentType ?? null,
			newOfferCount: payload.newOfferCount ?? null,
			lowestNewPrice: payload.lowestNewPrice ?? null,
			salesRank: payload.salesRank ?? null,
			rating: payload.rating ?? null,
			reviewCount: payload.reviewCount ?? null,
		};
		const decision = getPriceHistorySnapshotDecision(latest, {
			dealPrice: payload.dealPrice,
			listPrice,
			inStock: payload.inStock,
			sellerName: payload.sellerName,
		});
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
			sellerType: payload.sellerType ?? "unknown",
			...signals,
		});

		return response(payload.productId, "INSERTED_PRICE_CHANGE");
	} catch {
		logger.dbConnectionFailed();
		return Response.json(
			{ success: false, error: "Unable to ingest product payload." },
			{ status: 500 },
		);
	}
}
