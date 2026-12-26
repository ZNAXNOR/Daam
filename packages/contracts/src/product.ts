import { z } from "zod";
import { StorePlatformSchema, type StorePlatform } from "./platform";
import { BatchTelemetrySchema, RequestedSnapshotSchema } from "./telemetry";

export { StorePlatformSchema, type StorePlatform } from "./platform";

export type ExtractionMethod = "ld_json" | "main_state" | "dom_selector";
export type SellerType = "platform" | "third_party" | "unknown";
export type FulfillmentType = "amazon" | "fba" | "fbm" | "unknown";

export interface ProductSignals {
	brand?: string | null;
	categoryPath?: string[] | null;
	imageUrl?: string | null;
	buyBoxPrice?: number | null;
	listPrice?: number | null;
	couponDiscount?: number | null;
	shippingCost?: number | null;
	isLightningDeal?: boolean;
	sellerName?: string | null;
	fulfillmentType?: FulfillmentType;
	newOfferCount?: number | null;
	lowestNewPrice?: number | null;
	salesRank?: number | null;
	rating?: number | null;
	reviewCount?: number | null;
}

export const ProductAttributesSchema = z
	.object({
		packSize: z.string().trim().min(1).max(64).optional(),
		unitQty: z.number().positive().max(100_000).optional(),
		unit: z.enum(["g", "kg", "ml", "l", "pcs", "tabs", "caps", "strips", "tests"]).optional(),
		saltComposition: z.string().trim().min(1).max(160).optional(),
		parameterCount: z.number().int().positive().max(1000).optional(),
		reportHours: z.number().positive().max(720).optional(),
		labPartner: z.string().trim().min(1).max(64).optional(),
		subStore: z.string().trim().min(1).max(48).optional(),
	})
	.strict();

export type ProductAttributes = z.infer<typeof ProductAttributesSchema>;

export const SourceConfidenceSchema = z.enum(["pdp_json", "pdp_dom", "listing_card"]);
export type SourceConfidence = z.infer<typeof SourceConfidenceSchema>;

export interface ProductPayload extends ProductSignals {
	platform: StorePlatform;
	productId: string;
	title: string;
	dealPrice: number;
	mrp?: number | null;
	currency: string;
	couponDiscount?: number | null;
	inStock: boolean;
	sellerType?: SellerType;
	sellerId?: string | null;
	imageHash?: string;
	locationKey?: string;
	attributes?: ProductAttributes;
	extractionMethod: ExtractionMethod;
	sourceConfidence?: SourceConfidence;
	timestamp: number;
}

const nullableOptionalNonNegativeInteger = z.number().int().nonnegative().nullable().optional();
export const LocationKeySchema = z.string().min(1).max(32).regex(/^[a-z0-9_-]+$/i);

export const ProductPayloadSchema = z
	.object({
		platform: StorePlatformSchema,
		productId: z.string().trim().min(1).max(128),
		title: z.string().trim().min(1).max(2_000),
		dealPrice: z.number().int().positive(),
		mrp: z.number().int().positive().nullable().optional(),
		currency: z.string().regex(/^[A-Z]{3}$/),
		inStock: z.boolean(),
		sellerType: z.enum(["platform", "third_party", "unknown"]).optional(),
		sellerId: z.string().nullable().optional(),
		sellerName: z.string().nullable().optional(),
		brand: z.string().nullable().optional(),
		categoryPath: z.array(z.string()).nullable().optional(),
		imageUrl: z.string().url().nullable().optional(),
		buyBoxPrice: nullableOptionalNonNegativeInteger,
		listPrice: z.number().int().positive().nullable().optional(),
		couponDiscount: nullableOptionalNonNegativeInteger,
		shippingCost: nullableOptionalNonNegativeInteger,
		isLightningDeal: z.boolean().optional(),
		fulfillmentType: z.enum(["amazon", "fba", "fbm", "unknown"]).optional(),
		newOfferCount: nullableOptionalNonNegativeInteger,
		lowestNewPrice: nullableOptionalNonNegativeInteger,
		salesRank: nullableOptionalNonNegativeInteger,
		rating: z.number().finite().nonnegative().nullable().optional(),
		reviewCount: nullableOptionalNonNegativeInteger,
		imageHash: z.string().regex(/^[0-9a-f]{16}$/i).optional(),
		locationKey: LocationKeySchema.optional(),
		attributes: ProductAttributesSchema.optional(),
		extractionMethod: z.enum(["ld_json", "main_state", "dom_selector"]),
		sourceConfidence: SourceConfidenceSchema.optional(),
		timestamp: z.number().finite().positive(),
	})
	.superRefine((payload, context) => {
		// Prefer MRP for the cap; listPrice supports producers that only send the older field.
		const referencePrice = payload.mrp ?? payload.listPrice;
		if (referencePrice !== undefined && referencePrice !== null && payload.dealPrice > referencePrice * 1.05) {
			context.addIssue({
				code: "custom",
				path: ["dealPrice"],
				message: "DEAL_PRICE_EXCEEDS_MRP",
			});
		}
		if (
			payload.couponDiscount !== undefined &&
			payload.couponDiscount !== null &&
			payload.couponDiscount > payload.dealPrice
		) {
			context.addIssue({
				code: "custom",
				path: ["couponDiscount"],
				message: "COUPON_EXCEEDS_DEAL_PRICE",
			});
		}
	});

export type ParsedProductPayload = z.infer<typeof ProductPayloadSchema>;

export type IngestionAction =
	| "INSERTED_PRICE_CHANGE"
	| "SKIPPED_DEDUPLICATED"
	| "REJECTED_ANOMALY"
	| "QUARANTINED_PRICE_CHANGE"
	| "PROMOTED_PRICE_CHANGE";

export const IngestStatusSchema = z.enum([
	"inserted",
	"debounced",
	"quarantined",
	"promoted",
	"rejected",
]);

export type IngestStatus = z.infer<typeof IngestStatusSchema>;

export interface IngestionResponse {
	success: boolean;
	action: IngestionAction;
	status?: IngestStatus;
	reason?: string;
	productId: string;
}

export type ProductVerdictCode =
	| "tracking_started"
	| "lowest_seen"
	| "highest_seen"
	| "steady"
	| "true_deal"
	| "fair_price"
	| "inflated";

export type VerdictCode = ProductVerdictCode;
export type ProductVerdictTone = "neutral" | "positive" | "warning" | "negative";

export interface ProductVerdict {
	code: ProductVerdictCode;
	label: string;
	tone: ProductVerdictTone;
}

export interface ProductIntelligenceStats {
	currentPrice: number;
	minPrice: number;
	maxPrice: number;
	medianPrice: number;
	dataPoints: number;
}

export interface ProductIntelligenceHistoryPoint {
	timestamp: string;
	effectivePrice: number;
	mrp?: number;
}

export interface ProductIntelligenceResponse extends ProductSignals {
	verdict: ProductVerdict;
	stats: ProductIntelligenceStats;
	history: ProductIntelligenceHistoryPoint[];
}

export type ProductValidationCode =
	| "INVALID_PLATFORM"
	| "INVALID_PRODUCT_ID"
	| "INVALID_TITLE"
	| "INVALID_DEAL_PRICE"
	| "INVALID_MRP"
	| "DEAL_PRICE_EXCEEDS_MRP"
	| "INVALID_COUPON"
	| "COUPON_EXCEEDS_DEAL_PRICE"
	| "INVALID_CURRENCY"
	| "INVALID_SELLER_TYPE"
	| "INVALID_PRODUCT_SIGNAL"
	| "INVALID_IMAGE_HASH"
	| "INVALID_TIMESTAMP";

export interface ProductValidationResult {
	valid: boolean;
	errors: ProductValidationCode[];
}

const CURRENCY_PATTERN = /^[A-Z]{3}$/;

const VERDICT_CODES = [
	"tracking_started",
	"lowest_seen",
	"highest_seen",
	"steady",
	"true_deal",
	"fair_price",
	"inflated",
] as const satisfies readonly ProductVerdictCode[];
const VERDICT_TONES = [
	"neutral",
	"positive",
	"warning",
	"negative",
] as const satisfies readonly ProductVerdictTone[];

export const ProductIngestItemSchema = z.object({
	productId: z.string().trim().min(1).max(128),
	title: z.string().trim().min(1).max(2_000),
	dealPrice: z.number().int().positive().nullable().optional(),
	mrp: z.number().int().positive().nullable().optional(),
	imageUrl: z.string().url().nullable().optional(),
	sellerName: z.string().max(500).nullable().optional(),
	couponDiscount: z.number().int().nonnegative().nullable().optional(),
	currency: z.string().regex(CURRENCY_PATTERN),
	inStock: z.boolean(),
	timestamp: z.number().finite().positive(),
	source: z.enum(["pdp", "search", "carousel"]).default("pdp"),
	sourceConfidence: SourceConfidenceSchema.optional(),
	isSponsored: z.boolean().optional(),
	locationKey: LocationKeySchema.optional(),
	attributes: ProductAttributesSchema.optional(),
});

export type ProductIngestItem = z.input<typeof ProductIngestItemSchema>;

export const BatchIngestRequestSchema = z.object({
	platform: StorePlatformSchema,
	items: z.array(ProductIngestItemSchema).max(60),
	telemetry: BatchTelemetrySchema.optional(),
}).superRefine((request, context) => {
	if (request.items.length === 0 && !request.telemetry) {
		context.addIssue({
			code: "custom",
			path: ["items"],
			message: "Empty batches require telemetry.",
		});
	}
});

export type BatchIngestRequest = z.input<typeof BatchIngestRequestSchema>;

export const MiniVerdictSchema = z.object({
	code: z.enum(VERDICT_CODES),
	tone: z.enum(VERDICT_TONES),
	label: z.string(),
	medianPrice: z.number().finite().positive().nullable().optional(),
});

export type MiniVerdict = z.infer<typeof MiniVerdictSchema>;

const VerdictProductIdSchema = z.string().trim().min(1).max(128);

export const BatchVerdictsQuerySchema = z.object({
	platform: StorePlatformSchema,
	ids: z.preprocess(
		(value) => {
			const rawList =
				typeof value === "string"
					? value.split(",")
					: Array.isArray(value)
						? value.filter((item): item is string => typeof item === "string")
						: null;
			if (!rawList) {
				return value;
			}
			const seen = new Set<string>();
			const deduped: string[] = [];
			for (const entry of rawList) {
				const trimmed = entry.trim();
				if (trimmed.length > 0 && !seen.has(trimmed)) {
					seen.add(trimmed);
					deduped.push(trimmed);
				}
			}
			return deduped;
		},
		z.array(VerdictProductIdSchema).min(1).max(20),
	),
	locationKey: LocationKeySchema.optional(),
});

export type BatchVerdictsQuery = z.infer<typeof BatchVerdictsQuerySchema>;

export const BatchVerdictsResponseSchema = z.object({
	verdicts: z.record(z.string(), MiniVerdictSchema),
});

export type BatchVerdictsResponse = z.infer<typeof BatchVerdictsResponseSchema>;

export const BatchIngestResponseSchema = z.object({
	ingestedCount: z.number().int().nonnegative(),
	skippedCount: z.number().int().nonnegative(),
	insertedCount: z.number().int().nonnegative().optional(),
	debouncedCount: z.number().int().nonnegative().optional(),
	promotedCount: z.number().int().nonnegative().optional(),
	quarantinedCount: z.number().int().nonnegative().optional(),
	rejectedCount: z.number().int().nonnegative().optional(),
	verdicts: z.record(z.string(), MiniVerdictSchema),
	requestedSnapshot: RequestedSnapshotSchema.optional(),
});

export type BatchIngestResponse = z.infer<typeof BatchIngestResponseSchema>;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

export function isProductIntelligenceResponse(
	value: unknown,
): value is ProductIntelligenceResponse {
	if (!isRecord(value) || !isRecord(value.verdict) || !isRecord(value.stats)) {
		return false;
	}

	const { verdict, stats } = value;
	const optionalNullableNumbers = [
		"buyBoxPrice",
		"listPrice",
		"couponDiscount",
		"shippingCost",
		"newOfferCount",
		"lowestNewPrice",
		"salesRank",
		"rating",
		"reviewCount",
	] as const;
	const optionalNullableStrings = ["brand", "imageUrl", "sellerName"] as const;
	if (
		optionalNullableNumbers.some(
			(key) =>
				key in value &&
				value[key] !== undefined &&
				value[key] !== null &&
				(typeof value[key] !== "number" || !Number.isFinite(value[key])),
		) ||
		optionalNullableStrings.some(
			(key) =>
				key in value &&
				value[key] !== undefined &&
				value[key] !== null &&
				typeof value[key] !== "string",
		) ||
		("categoryPath" in value &&
			value.categoryPath !== undefined &&
			value.categoryPath !== null &&
			(!Array.isArray(value.categoryPath) ||
				!value.categoryPath.every((part) => typeof part === "string"))) ||
		("isLightningDeal" in value &&
			value.isLightningDeal !== undefined &&
			typeof value.isLightningDeal !== "boolean") ||
		("fulfillmentType" in value &&
			value.fulfillmentType !== undefined &&
			!(["amazon", "fba", "fbm", "unknown"] as const).includes(
				value.fulfillmentType as FulfillmentType,
			))
	) {
		return false;
	}

	if (
		typeof verdict.code !== "string" ||
		!VERDICT_CODES.includes(verdict.code as ProductVerdictCode) ||
		typeof verdict.label !== "string" ||
		typeof verdict.tone !== "string" ||
		!VERDICT_TONES.includes(verdict.tone as ProductVerdictTone) ||
		typeof stats.currentPrice !== "number" ||
		!Number.isFinite(stats.currentPrice) ||
		typeof stats.minPrice !== "number" ||
		!Number.isFinite(stats.minPrice) ||
		typeof stats.maxPrice !== "number" ||
		!Number.isFinite(stats.maxPrice) ||
		typeof stats.medianPrice !== "number" ||
		!Number.isFinite(stats.medianPrice) ||
		typeof stats.dataPoints !== "number" ||
		!Number.isInteger(stats.dataPoints) ||
		!Array.isArray(value.history)
	) {
		return false;
	}

	return value.history.every((point: unknown) => {
		if (!isRecord(point)) {
			return false;
		}

		return (
			typeof point.timestamp === "string" &&
			Number.isFinite(Date.parse(point.timestamp)) &&
			typeof point.effectivePrice === "number" &&
			Number.isFinite(point.effectivePrice) &&
			(point.mrp === undefined ||
				(typeof point.mrp === "number" && Number.isFinite(point.mrp)))
		);
	});
}

const VALIDATION_CODES = new Set<ProductValidationCode>([
	"INVALID_PLATFORM",
	"INVALID_PRODUCT_ID",
	"INVALID_TITLE",
	"INVALID_DEAL_PRICE",
	"INVALID_MRP",
	"DEAL_PRICE_EXCEEDS_MRP",
	"INVALID_COUPON",
	"COUPON_EXCEEDS_DEAL_PRICE",
	"INVALID_CURRENCY",
	"INVALID_SELLER_TYPE",
	"INVALID_PRODUCT_SIGNAL",
	"INVALID_IMAGE_HASH",
	"INVALID_TIMESTAMP",
]);

function validationCodeForIssue(issue: z.ZodIssue): ProductValidationCode {
	if (issue.code === "custom" && VALIDATION_CODES.has(issue.message as ProductValidationCode)) {
		return issue.message as ProductValidationCode;
	}
	const field = issue.path[0];
	if (field === "platform") return "INVALID_PLATFORM";
	if (field === "productId") return "INVALID_PRODUCT_ID";
	if (field === "title") return "INVALID_TITLE";
	if (field === "dealPrice") return "INVALID_DEAL_PRICE";
	if (field === "mrp" || field === "listPrice") return "INVALID_MRP";
	if (field === "couponDiscount") return "INVALID_COUPON";
	if (field === "currency") return "INVALID_CURRENCY";
	if (field === "sellerType" || field === "fulfillmentType") return "INVALID_SELLER_TYPE";
	if (field === "imageHash") return "INVALID_IMAGE_HASH";
	if (field === "timestamp") return "INVALID_TIMESTAMP";
	return "INVALID_PRODUCT_SIGNAL";
}

export function validateProductPayload(payload: unknown): ProductValidationResult {
	const parsed = ProductPayloadSchema.safeParse(payload);
	const errors = parsed.success
		? []
		: [...new Set(parsed.error.issues.map(validationCodeForIssue))];

	return { valid: errors.length === 0, errors };
}
