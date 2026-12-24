export interface JsonLdProduct {
	title: string | null;
	brand: string | null;
	sku: string | null;
	mpn: string | null;
	gtin13: string | null;
	imageUrl: string | null;
	currency: string | null;
	dealPrice: number | null;
	mrp: number | null;
	inStock: boolean;
	rating: number | null;
	reviewCount: number | null;
	sellerName: string | null;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
	if (typeof value !== "string") {
		return null;
	}
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}

function parsePositiveNumber(value: unknown): number | null {
	if (typeof value === "number") {
		return Number.isFinite(value) && value > 0 ? value : null;
	}
	if (typeof value === "string") {
		const cleaned = value.replace(/[^0-9.]/g, "");
		if (!cleaned) {
			return null;
		}
		const parsed = Number.parseFloat(cleaned);
		return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
	}
	return null;
}

function parseRoundedPrice(value: unknown): number | null {
	const parsed = parsePositiveNumber(value);
	if (parsed === null) {
		return null;
	}
	const rounded = Math.round(parsed);
	return rounded > 0 ? rounded : null;
}

function isProductType(typeValue: unknown): boolean {
	const matches = (entry: unknown): boolean => {
		if (typeof entry !== "string") {
			return false;
		}
		const normalized = entry.trim().toLowerCase();
		return normalized === "product" || normalized.endsWith("/product");
	};
	if (Array.isArray(typeValue)) {
		return typeValue.some(matches);
	}
	return matches(typeValue);
}

function collectProductNodes(node: unknown, out: UnknownRecord[]): void {
	if (Array.isArray(node)) {
		for (const item of node) {
			collectProductNodes(item, out);
		}
		return;
	}
	if (!isRecord(node)) {
		return;
	}
	if (isProductType(node["@type"])) {
		out.push(node);
	}
	if (Array.isArray(node["@graph"])) {
		collectProductNodes(node["@graph"], out);
	}
}

function extractBrand(brandValue: unknown): string | null {
	const direct = asNonEmptyString(brandValue);
	if (direct) {
		return direct;
	}
	if (isRecord(brandValue)) {
		return asNonEmptyString(brandValue.name);
	}
	return null;
}

function extractImageUrl(imageValue: unknown): string | null {
	const direct = asNonEmptyString(imageValue);
	if (direct) {
		return direct;
	}
	if (Array.isArray(imageValue)) {
		for (const entry of imageValue) {
			const resolved = extractImageUrl(entry);
			if (resolved) {
				return resolved;
			}
		}
		return null;
	}
	if (isRecord(imageValue)) {
		return asNonEmptyString(imageValue.url) ?? asNonEmptyString(imageValue.contentUrl);
	}
	return null;
}

function pickPrimaryOffer(offersValue: unknown): UnknownRecord | null {
	if (isRecord(offersValue)) {
		return offersValue;
	}
	if (Array.isArray(offersValue)) {
		const records = offersValue.filter(isRecord);
		if (records.length === 0) {
			return null;
		}
		const withPrice = records.find(
			(offer) =>
				parseRoundedPrice(offer.price) !== null ||
				parseRoundedPrice(offer.lowPrice) !== null,
		);
		return withPrice ?? records[0] ?? null;
	}
	return null;
}

function extractMrpFromPriceSpec(
	specValue: unknown,
	dealPrice: number | null,
): number | null {
	const specs = Array.isArray(specValue) ? specValue.filter(isRecord) : isRecord(specValue) ? [specValue] : [];
	for (const spec of specs) {
		const candidate =
			parseRoundedPrice(spec.maxPrice) ?? parseRoundedPrice(spec.price);
		if (candidate !== null && (dealPrice === null || candidate > dealPrice)) {
			return candidate;
		}
	}
	return null;
}

function normalizeProductNode(node: UnknownRecord): JsonLdProduct {
	const offer = pickPrimaryOffer(node.offers);
	const lowPrice = offer ? parseRoundedPrice(offer.lowPrice) : null;
	const directPrice = offer ? parseRoundedPrice(offer.price) : null;
	const dealPrice = directPrice ?? lowPrice;

	const highPrice = offer ? parseRoundedPrice(offer.highPrice) : null;
	const specMrp = offer
		? extractMrpFromPriceSpec(offer.priceSpecification, dealPrice)
		: null;
	const mrp =
		highPrice !== null && (lowPrice !== null ? highPrice > lowPrice : dealPrice !== null && highPrice > dealPrice)
			? highPrice
			: specMrp;

	const availability = offer ? asNonEmptyString(offer.availability) : null;
	const inStock = Boolean(availability && /\bInStock\b/i.test(availability));

	const sellerName =
		offer && isRecord(offer.seller) ? asNonEmptyString(offer.seller.name) : null;
	const currency = offer ? asNonEmptyString(offer.priceCurrency)?.toUpperCase() ?? null : null;

	const aggregateRating = isRecord(node.aggregateRating) ? node.aggregateRating : null;
	const rating = aggregateRating ? parsePositiveNumber(aggregateRating.ratingValue) : null;
	const rawReviewCount = aggregateRating
		? (aggregateRating.reviewCount ?? aggregateRating.ratingCount)
		: null;
	const reviewCount = parseRoundedPrice(rawReviewCount);

	return {
		title: asNonEmptyString(node.name),
		brand: extractBrand(node.brand),
		sku: asNonEmptyString(node.sku),
		mpn: asNonEmptyString(node.mpn),
		gtin13: asNonEmptyString(node.gtin13),
		imageUrl: extractImageUrl(node.image),
		currency,
		dealPrice,
		mrp,
		inStock,
		rating,
		reviewCount,
		sellerName,
	};
}

export function extractJsonLdProducts(doc: Document): JsonLdProduct[] {
	const scripts = doc.querySelectorAll('script[type="application/ld+json"]');
	const products: JsonLdProduct[] = [];

	for (const script of scripts) {
		const raw = script.textContent?.trim();
		if (!raw) {
			continue;
		}
		let parsed: unknown;
		try {
			parsed = JSON.parse(raw);
		} catch {
			continue;
		}
		const nodes: UnknownRecord[] = [];
		collectProductNodes(parsed, nodes);
		for (const node of nodes) {
			products.push(normalizeProductNode(node));
		}
	}

	return products;
}

export function extractPrimaryJsonLdProduct(doc: Document): JsonLdProduct | null {
	const products = extractJsonLdProducts(doc);
	if (products.length === 0) {
		return null;
	}
	return (
		products.find((product) => product.title !== null && product.dealPrice !== null) ??
		products.find((product) => product.title !== null) ??
		products[0] ??
		null
	);
}
