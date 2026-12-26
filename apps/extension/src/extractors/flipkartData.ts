import type {
	ProductAttributes,
	ProductIngestItem,
	ProductPayload,
} from "@daam/contracts";
import { extractPrimaryJsonLdProduct } from "./jsonLd";
import { LocationKeySchema } from "@daam/contracts";

export type FlipkartPlatform = "flipkart" | "flipkart_minutes";

export interface FlipkartParseContext {
	platform: FlipkartPlatform;
	url: URL;
	timestamp?: number;
}

export interface FlipkartParsedPage {
	pdp: ProductPayload | null;
	items: ProductIngestItem[];
}

type UnknownRecord = Record<string, unknown>;

const RUPEE_LEAF_PATTERN = /^₹[\s\u00A0]*([\d,]+(?:\.\d{1,2})?)$/;
const RUPEE_INLINE_PATTERN = /₹[\s\u00A0]*([\d,]+(?:\.\d{1,2})?)/;
const PINCODE_PATTERN = /\b([1-9]\d{5})\b/;
const PACK_SIZE_PATTERN =
	/\b(\d+(?:\.\d+)?)\s*(kg|g|gm|gms|grams?|ml|l|ltr|litres?|liters?|pcs|pc|pieces?|tabs?|tablets?|caps?|capsules?|strips?)\b/i;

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

function parsePositiveInt(value: unknown): number | null {
	if (typeof value === "number") {
		return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
	}
	if (typeof value === "string") {
		const cleaned = value.replace(/[^0-9.]/g, "");
		if (!cleaned) {
			return null;
		}
		const parsed = Number.parseFloat(cleaned);
		return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
	}
	return null;
}

function parseNonNegativeFloat(value: unknown): number | null {
	if (typeof value === "number") {
		return Number.isFinite(value) && value >= 0 ? value : null;
	}
	if (typeof value === "string") {
		const parsed = Number.parseFloat(value.replace(/[^0-9.]/g, ""));
		return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
	}
	return null;
}

export function isFlipkartHost(hostname: string): boolean {
	const lower = hostname.toLowerCase();
	return lower === "flipkart.com" || lower.endsWith(".flipkart.com");
}

export function isFlipkartMinutesUrl(url: URL): boolean {
	if (!isFlipkartHost(url.hostname)) {
		return false;
	}
	if (url.searchParams.get("marketplace")?.toUpperCase() === "HYPERLOCAL") {
		return true;
	}
	const pathname = url.pathname.toLowerCase();
	return (
		pathname.includes("/flipkart-minutes") ||
		pathname.includes("/hyperlocal-") ||
		pathname.startsWith("/hyperlocal")
	);
}

export function extractFlipkartProductId(url: URL): string | null {
	const pid = url.searchParams.get("pid")?.trim();
	if (pid && /^[a-z0-9_-]{4,64}$/i.test(pid)) {
		return pid;
	}
	const itmMatch = url.pathname.match(/\/p\/(itm[a-z0-9]+)/i);
	if (itmMatch?.[1]) {
		return itmMatch[1];
	}
	return null;
}

export function extractFlipkartProductIdFromHref(
	href: string,
	baseOrigin = "https://www.flipkart.com",
): string | null {
	if (!href) {
		return null;
	}
	try {
		return extractFlipkartProductId(new URL(href, baseOrigin));
	} catch {
		return null;
	}
}

export function isFlipkartPdpUrl(url: URL): boolean {
	if (!isFlipkartHost(url.hostname)) {
		return false;
	}
	if (/\/p\/itm[a-z0-9]+/i.test(url.pathname)) {
		return true;
	}
	return Boolean(url.searchParams.get("pid") && /\/p\//i.test(url.pathname));
}

export function isFlipkartListingUrl(url: URL): boolean {
	if (!isFlipkartHost(url.hostname) || isFlipkartPdpUrl(url)) {
		return false;
	}
	const pathname = url.pathname.toLowerCase();
	if (
		/^\/(viewcart|checkout|account|orders|plus|travel|flights|login|supercoin)(\/|$)/i.test(
			pathname,
		)
	) {
		return false;
	}
	return true;
}

export function resolveFlipkartImageUrl(raw: unknown): string | null {
	const str = asNonEmptyString(raw);
	if (!str) {
		return null;
	}
	let resolved = str
		.replace(/\{@width\}/gi, "416")
		.replace(/\{@height\}/gi, "416")
		.replace(/\{@quality\}/gi, "70");
	if (resolved.startsWith("//")) {
		resolved = `https:${resolved}`;
	} else if (resolved.startsWith("http://")) {
		resolved = `https://${resolved.slice("http://".length)}`;
	}
	try {
		const parsed = new URL(resolved);
		return parsed.protocol === "https:" ? parsed.toString() : null;
	} catch {
		return null;
	}
}

function normalizePackUnit(
	rawUnit: string,
): ProductAttributes["unit"] | undefined {
	const lower = rawUnit.toLowerCase();
	if (lower === "g" || lower === "gm" || lower === "gms" || lower.startsWith("gram")) {
		return "g";
	}
	if (lower === "kg") {
		return "kg";
	}
	if (lower === "ml") {
		return "ml";
	}
	if (lower === "l" || lower === "ltr" || lower.startsWith("lit")) {
		return "l";
	}
	if (lower === "pc" || lower === "pcs" || lower.startsWith("piece")) {
		return "pcs";
	}
	if (lower.startsWith("tab")) {
		return "tabs";
	}
	if (lower.startsWith("cap")) {
		return "caps";
	}
	if (lower.startsWith("strip")) {
		return "strips";
	}
	return undefined;
}

export function parseFlipkartAttributes(
	title: string,
	subtitle?: string | null,
): ProductAttributes | undefined {
	const combined = subtitle ? `${title} ${subtitle}` : title;
	const match = combined.match(PACK_SIZE_PATTERN);
	if (!match?.[1] || !match[2]) {
		return undefined;
	}
	const unitQty = Number.parseFloat(match[1]);
	const unit = normalizePackUnit(match[2]);
	if (!Number.isFinite(unitQty) || unitQty <= 0 || !unit) {
		return undefined;
	}
	return {
		packSize: `${match[1]} ${unit}`,
		unitQty,
		unit,
	};
}

function extractPricing(
	pricingObj: unknown,
): { dealPrice: number | null; mrp: number | null } {
	if (!isRecord(pricingObj)) {
		return { dealPrice: null, mrp: null };
	}
	let dealPrice =
		parsePositiveInt(
			isRecord(pricingObj.finalPrice)
				? pricingObj.finalPrice.decimalValue ?? pricingObj.finalPrice.value
				: undefined,
		) ??
		parsePositiveInt(pricingObj.finalPriceValue) ??
		parsePositiveInt(pricingObj.sellingPrice);
	let mrp =
		parsePositiveInt(
			isRecord(pricingObj.mrp)
				? pricingObj.mrp.decimalValue ?? pricingObj.mrp.value
				: undefined,
		) ?? parsePositiveInt(pricingObj.mrpValue);

	if (Array.isArray(pricingObj.prices)) {
		for (const entry of pricingObj.prices) {
			if (!isRecord(entry)) {
				continue;
			}
			const priceType = asNonEmptyString(entry.priceType)?.toUpperCase();
			const val = parsePositiveInt(entry.decimalValue ?? entry.value);
			if (!val) {
				continue;
			}
			if (priceType === "FSP" || priceType === "SPECIAL_PRICE") {
				dealPrice ??= val;
			} else if (priceType === "MRP") {
				mrp ??= val;
			}
		}
	}

	if (dealPrice !== null && mrp !== null && dealPrice > mrp * 1.05) {
		mrp = null;
	}
	return { dealPrice, mrp };
}

function extractInStock(node: UnknownRecord): boolean {
	const availability = isRecord(node.availability) ? node.availability : null;
	const displayState =
		asNonEmptyString(availability?.displayState) ??
		asNonEmptyString(node.listingStatus) ??
		asNonEmptyString(node.availabilityStatus);
	if (displayState) {
		const upper = displayState.toUpperCase();
		if (
			upper.includes("OUT_OF_STOCK") ||
			upper.includes("UNAVAILABLE") ||
			upper.includes("SOLD_OUT")
		) {
			return false;
		}
	}
	if (asNonEmptyString(availability?.intent)?.toLowerCase() === "negative") {
		return false;
	}
	if (typeof node.inStock === "boolean") {
		return node.inStock;
	}
	return true;
}

function extractTitleFromProductNode(node: UnknownRecord): string | null {
	if (isRecord(node.titles)) {
		const title =
			asNonEmptyString(node.titles.title) ??
			asNonEmptyString(node.titles.newTitle) ??
			asNonEmptyString(node.titles.coSubtitle);
		if (title) {
			return title;
		}
	}
	return (
		asNonEmptyString(node.title) ??
		asNonEmptyString(node.productTitle) ??
		asNonEmptyString(node.name)
	);
}

function extractImageFromProductNode(node: UnknownRecord): string | null {
	if (isRecord(node.media) && Array.isArray(node.media.images)) {
		for (const img of node.media.images) {
			if (isRecord(img)) {
				const resolved = resolveFlipkartImageUrl(img.url);
				if (resolved) {
					return resolved;
				}
			}
		}
	}
	if (Array.isArray(node.images)) {
		for (const img of node.images) {
			if (isRecord(img)) {
				const resolved = resolveFlipkartImageUrl(img.url);
				if (resolved) {
					return resolved;
				}
			}
		}
	}
	return resolveFlipkartImageUrl(node.imageUrl ?? node.image);
}

function buildIngestItemFromNode(
	node: UnknownRecord,
	source: "search" | "carousel",
	baseUrl: URL,
): ProductIngestItem | null {
	const unwrapped = isRecord(node.productInfo) ? node.productInfo : node;
	const rawProduct = isRecord(unwrapped.value) ? unwrapped.value : unwrapped;
	const actionUrl =
		(isRecord(unwrapped.action) ? asNonEmptyString(unwrapped.action.url) : null) ??
		(isRecord(node.action) ? asNonEmptyString(node.action.url) : null);
	const rawUrl =
		asNonEmptyString(rawProduct.smartUrl) ??
		asNonEmptyString(rawProduct.baseUrl) ??
		asNonEmptyString(rawProduct.url) ??
		actionUrl;
	const pid =
		asNonEmptyString(rawProduct.id) ??
		asNonEmptyString(rawProduct.productId) ??
		asNonEmptyString(rawProduct.pid) ??
		(rawUrl ? extractFlipkartProductIdFromHref(rawUrl, baseUrl.origin) : null);
	if (!pid) {
		return null;
	}

	const title = extractTitleFromProductNode(rawProduct);
	if (!title) {
		return null;
	}

	const { dealPrice, mrp } = extractPricing(rawProduct.pricing ?? node.pricing);
	if (!dealPrice) {
		return null;
	}

	const brand =
		asNonEmptyString(rawProduct.productBrand) ??
		asNonEmptyString(rawProduct.brand) ??
		(isRecord(rawProduct.titles) ? asNonEmptyString(rawProduct.titles.superTitle) : null);
	const subtitle = isRecord(rawProduct.titles)
		? asNonEmptyString(rawProduct.titles.subtitle)
		: asNonEmptyString(rawProduct.subtitle);
	const attributes = parseFlipkartAttributes(title, subtitle);
	const ratingNode = isRecord(rawProduct.rating) ? rawProduct.rating : null;
	const rating = ratingNode ? parseNonNegativeFloat(ratingNode.average) : null;
	const reviewCount = ratingNode
		? parsePositiveInt(ratingNode.reviewCount ?? ratingNode.count)
		: null;
	const imageUrl = extractImageFromProductNode(rawProduct);

	return {
		productId: pid,
		title,
		dealPrice,
		...(mrp ? { mrp } : {}),
		currency: "INR",
		inStock: extractInStock(rawProduct),
		source,
		...(brand ? { brand } : {}),
		...(imageUrl ? { imageUrl } : {}),
		...(rating !== null ? { rating } : {}),
		...(reviewCount !== null ? { reviewCount } : {}),
		...(attributes ? { attributes } : {}),
		timestamp: Date.now(),
	};
}

function collectWidgetRecords(payload: unknown): UnknownRecord[] {
	const widgets: UnknownRecord[] = [];
	const seen = new Set<unknown>();

	const visit = (node: unknown, depth: number): void => {
		if (depth > 10 || node === null || typeof node !== "object" || seen.has(node)) {
			return;
		}
		seen.add(node);

		if (Array.isArray(node)) {
			for (const entry of node) {
				visit(entry, depth + 1);
			}
			return;
		}

		const record = node as UnknownRecord;
		if (isRecord(record.widget) && typeof record.widget.type === "string") {
			widgets.push(record.widget);
		} else if (typeof record.type === "string" && isRecord(record.data)) {
			widgets.push(record);
		}

		for (const key of Object.keys(record)) {
			if (key === "seoData" || key === "analyticsData" || key === "tracking") {
				continue;
			}
			visit(record[key], depth + 1);
		}
	};

	visit(payload, 0);
	return widgets;
}

const LISTING_WIDGET_TYPES = new Set([
	"PRODUCT_SUMMARY",
	"HYPERLOCAL_PRODUCT",
	"BROWSE_PRODUCT",
	"PRODUCT_CARD",
]);

const PDP_WIDGET_TYPES = new Set([
	"PRODUCT_PAGE_SUMMARY_V2",
	"PRODUCT_PAGE_SUMMARY",
]);

export function parseFlipkartPageData(
	payload: unknown,
	context: FlipkartParseContext,
): FlipkartParsedPage | null {
	if (!isRecord(payload)) {
		return null;
	}

	const widgets = collectWidgetRecords(payload);
	if (widgets.length === 0) {
		return null;
	}

	const itemsById = new Map<string, ProductIngestItem>();
	let pdpTitle: string | null = null;
	let pdpBrand: string | null = null;
	let pdpDealPrice: number | null = null;
	let pdpMrp: number | null = null;
	let pdpInStock = true;
	let pdpSellerName: string | null = null;
	let pdpImageUrl: string | null = null;
	let pdpRating: number | null = null;
	let pdpReviewCount: number | null = null;
	let pdpAttributes: ProductAttributes | undefined;
	let pdpProductId: string | null = extractFlipkartProductId(context.url);

	for (const widget of widgets) {
		const widgetType = String(widget.type).toUpperCase();
		const data = isRecord(widget.data) ? widget.data : null;
		if (!data) {
			continue;
		}

		if (LISTING_WIDGET_TYPES.has(widgetType)) {
			const rawCandidates: unknown[] = [];
			if (Array.isArray(data.products)) {
				rawCandidates.push(...data.products);
			}
			if (Array.isArray(data.renderableComponents)) {
				rawCandidates.push(...data.renderableComponents);
			}
			if (rawCandidates.length === 0 && isRecord(data.productInfo)) {
				rawCandidates.push(data.productInfo);
			}
			for (const candidate of rawCandidates) {
				if (!isRecord(candidate)) {
					continue;
				}
				const item = buildIngestItemFromNode(candidate, "search", context.url);
				if (item && !itemsById.has(item.productId)) {
					itemsById.set(item.productId, item);
				}
			}
			continue;
		}

		if (PDP_WIDGET_TYPES.has(widgetType)) {
			const title = extractTitleFromProductNode(data);
			if (title) {
				pdpTitle ??= title;
				const subtitle = isRecord(data.titles)
					? asNonEmptyString(data.titles.subtitle)
					: asNonEmptyString(data.subtitle);
				pdpAttributes ??= parseFlipkartAttributes(title, subtitle);
			}
			pdpBrand ??=
				asNonEmptyString(data.productBrand) ??
				asNonEmptyString(data.brand) ??
				(isRecord(data.titles) ? asNonEmptyString(data.titles.superTitle) : null);
			const pricing = extractPricing(data.pricing);
			pdpDealPrice ??= pricing.dealPrice;
			pdpMrp ??= pricing.mrp;
			pdpInStock = pdpInStock && extractInStock(data);
			pdpImageUrl ??= extractImageFromProductNode(data);
			if (isRecord(data.rating)) {
				pdpRating ??= parseNonNegativeFloat(data.rating.average);
				pdpReviewCount ??= parsePositiveInt(
					data.rating.reviewCount ?? data.rating.count,
				);
			}
			pdpProductId ??=
				asNonEmptyString(data.productId) ?? asNonEmptyString(data.pid);
			continue;
		}

		if (widgetType === "PRICING") {
			const pricing = extractPricing(data.pricing ?? data);
			pdpDealPrice ??= pricing.dealPrice;
			pdpMrp ??= pricing.mrp;
			continue;
		}

		if (widgetType === "SELLER_V2" || widgetType === "SELLER") {
			const sellerInfo = isRecord(data.sellerInfo)
				? data.sellerInfo
				: isRecord(data.value)
					? data.value
					: data;
			pdpSellerName ??=
				asNonEmptyString(sellerInfo.name) ?? asNonEmptyString(sellerInfo.sellerName);
		}
	}

	let pdp: ProductPayload | null = null;
	if (pdpProductId && pdpTitle && pdpDealPrice) {
		pdp = {
			platform: context.platform,
			productId: pdpProductId,
			title: pdpTitle,
			dealPrice: pdpDealPrice,
			...(pdpMrp && pdpDealPrice <= pdpMrp * 1.05 ? { mrp: pdpMrp } : {}),
			currency: "INR",
			inStock: pdpInStock,
			...(pdpBrand ? { brand: pdpBrand } : {}),
			...(pdpImageUrl ? { imageUrl: pdpImageUrl } : {}),
			...(pdpSellerName ? { sellerName: pdpSellerName } : {}),
			...(pdpRating !== null ? { rating: pdpRating } : {}),
			...(pdpReviewCount !== null ? { reviewCount: pdpReviewCount } : {}),
			...(pdpAttributes ? { attributes: pdpAttributes } : {}),
			extractionMethod: "main_state",
			timestamp: context.timestamp ?? Date.now(),
		};
	}

	const items = [...itemsById.values()];
	if (!pdp && items.length === 0) {
		return null;
	}
	return { pdp, items };
}

const NON_PRODUCT_P_PATH_PATTERN =
	/\/(product-reviews|ratings-reviews|sellers|write-question|q)\b/i;

function extractPricesFromHeroBlock(block: Element): {
	dealPrice: number | null;
	mrp: number | null;
	dealPriceElement: Element | null;
} {
	let dealPrice: number | null = null;
	let dealPriceElement: Element | null = null;
	const mrpCandidates: number[] = [];

	for (const element of block.querySelectorAll("div, span, s, del")) {
		if (element.children.length > 3) {
			continue;
		}
		if (element.closest('a[href*="/p/"]')) {
			continue;
		}
		const text = element.textContent?.trim() ?? "";
		if (!text || text.length > 24 || /%|off|value/i.test(text)) {
			continue;
		}
		const rupeeMatch = text.match(RUPEE_LEAF_PATTERN);
		if (rupeeMatch?.[1]) {
			const val = parsePositiveInt(rupeeMatch[1]);
			if (!val) {
				continue;
			}
			const isStrike =
				element.tagName === "S" ||
				element.tagName === "DEL" ||
				(typeof window !== "undefined" &&
					window.getComputedStyle?.(element)?.textDecorationLine?.includes("line-through"));
			if (!isStrike && dealPrice === null) {
				dealPrice = val;
				dealPriceElement = element;
			} else {
				mrpCandidates.push(val);
			}
			continue;
		}

		// Modern Flipkart PDP renders MRP as a plain comma-formatted number (e.g., "3,399") without "₹".
		if (/^\d{1,3}(?:,\d{3})+$/.test(text) || /^\d{3,7}$/.test(text)) {
			const val = parsePositiveInt(text);
			if (val) {
				mrpCandidates.push(val);
			}
		}
	}

	const mrp =
		dealPrice !== null
			? (mrpCandidates.find((candidate) => candidate > dealPrice!) ?? null)
			: null;
	return { dealPrice, mrp, dealPriceElement };
}

function findDomPricesNearHeading(doc: Document): {
	dealPrice: number | null;
	mrp: number | null;
} {
	const h1 = doc.querySelector("h1");

	// 1. Modern Flipkart PDP: h1 and price live in sibling [data-item-key] blocks inside the right column.
	const h1ItemBlock = h1?.closest("[data-item-key]");
	if (h1ItemBlock?.parentElement) {
		let sibling: Element | null = h1ItemBlock.nextElementSibling;
		while (sibling) {
			if (sibling.hasAttribute("data-item-key") && !sibling.querySelector('a[href*="/p/"]')) {
				const text = sibling.textContent ?? "";
				if (
					text.includes("₹") &&
					!/\b(apply offers|bank offers|add to cart|buy now|similar products)\b/i.test(
						text,
					)
				) {
					const extracted = extractPricesFromHeroBlock(sibling);
					if (extracted.dealPrice !== null) {
						if (
							extracted.dealPriceElement &&
							!extracted.dealPriceElement.hasAttribute("data-daam-pdp-price")
						) {
							extracted.dealPriceElement.setAttribute("data-daam-pdp-price", "1");
						}
						return { dealPrice: extracted.dealPrice, mrp: extracted.mrp };
					}
				}
			}
			sibling = sibling.nextElementSibling;
		}
	}

	// 2. Classic Flipkart PDP: walk up from h1 through enclosing containers before falling back to body.
	const scopes: ParentNode[] = [];
	let ancestor: Element | null = h1?.parentElement ?? null;
	for (let depth = 0; depth < 6 && ancestor && ancestor !== doc.body; depth += 1) {
		scopes.push(ancestor);
		ancestor = ancestor.parentElement;
	}
	if (doc.body) {
		scopes.push(doc.body);
	}

	for (const scope of scopes) {
		const prices: number[] = [];
		let dealPriceElement: Element | null = null;
		const elements = scope.querySelectorAll("div, span");
		for (const element of elements) {
			if (element.children.length > 3) {
				continue;
			}
			if (element.closest('a[href*="/p/"]')) {
				continue;
			}
			// Ignore carousel/banner prices that appear before <h1> in document order.
			if (h1 && !(h1.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING)) {
				continue;
			}
			const text = element.textContent?.trim() ?? "";
			const match = text.match(RUPEE_LEAF_PATTERN);
			if (!match?.[1]) {
				continue;
			}
			const val = parsePositiveInt(match[1]);
			if (val) {
				if (prices.length === 0) {
					dealPriceElement = element;
				}
				prices.push(val);
			}
			if (prices.length >= 4) {
				break;
			}
		}
		if (prices.length > 0) {
			if (dealPriceElement && !dealPriceElement.hasAttribute("data-daam-pdp-price")) {
				dealPriceElement.setAttribute("data-daam-pdp-price", "1");
			}
			const dealPrice = prices[0] ?? null;
			const mrp = prices.find((candidate) => dealPrice !== null && candidate > dealPrice) ?? null;
			return { dealPrice, mrp };
		}
	}
	return { dealPrice: null, mrp: null };
}

function detectDomInStock(doc: Document): boolean {
	const h1 = doc.querySelector("h1");
	const scope = h1?.parentElement?.parentElement ?? doc.body;
	if (!scope) {
		return true;
	}
	const text = scope.textContent ?? "";
	return !/\b(sold out|currently unavailable|out of stock)\b/i.test(text);
}

export function extractFlipkartPdp(
	doc: Document,
	url: URL,
	platform: FlipkartPlatform,
	cachedPdp?: ProductPayload | null,
): ProductPayload | null {
	const productId = extractFlipkartProductId(url) ?? cachedPdp?.productId ?? null;
	if (!productId) {
		return null;
	}

	const jsonLd = extractPrimaryJsonLdProduct(doc);
	const domPrices = findDomPricesNearHeading(doc);
	const ogTitle = doc
		.querySelector<HTMLMetaElement>('meta[property="og:title"]')
		?.content?.trim();
	const h1Title = doc.querySelector("h1")?.textContent?.trim();

	const title =
		cachedPdp?.title ??
		jsonLd?.title ??
		(h1Title && h1Title.length > 0 ? h1Title : null) ??
		(ogTitle && ogTitle.length > 0 ? ogTitle : null);
	if (!title) {
		return null;
	}

	const dealPrice = cachedPdp?.dealPrice ?? jsonLd?.dealPrice ?? domPrices.dealPrice;
	if (!dealPrice || dealPrice <= 0) {
		return null;
	}

	const candidateMrp = cachedPdp?.mrp ?? jsonLd?.mrp ?? domPrices.mrp ?? null;
	const mrp =
		candidateMrp !== null && dealPrice <= candidateMrp * 1.05 ? candidateMrp : null;
	const inStock =
		cachedPdp?.inStock ?? jsonLd?.inStock ?? detectDomInStock(doc);
	const attributes = cachedPdp?.attributes ?? parseFlipkartAttributes(title);
	const imageUrl =
		cachedPdp?.imageUrl ?? resolveFlipkartImageUrl(jsonLd?.imageUrl);
	const extractionMethod = cachedPdp
		? cachedPdp.extractionMethod
		: jsonLd?.dealPrice
			? "ld_json"
			: "dom_selector";

	return {
		platform,
		productId,
		title,
		dealPrice,
		...(mrp ? { mrp } : {}),
		currency: jsonLd?.currency ?? "INR",
		inStock,
		...(cachedPdp?.brand ?? jsonLd?.brand
			? { brand: cachedPdp?.brand ?? jsonLd?.brand ?? undefined }
			: {}),
		...(imageUrl ? { imageUrl } : {}),
		...(cachedPdp?.sellerName ?? jsonLd?.sellerName
			? { sellerName: cachedPdp?.sellerName ?? jsonLd?.sellerName ?? undefined }
			: {}),
		...(cachedPdp?.rating ?? jsonLd?.rating
			? { rating: cachedPdp?.rating ?? jsonLd?.rating ?? undefined }
			: {}),
		...(cachedPdp?.reviewCount ?? jsonLd?.reviewCount
			? { reviewCount: cachedPdp?.reviewCount ?? jsonLd?.reviewCount ?? undefined }
			: {}),
		...(attributes ? { attributes } : {}),
		extractionMethod,
		timestamp: Date.now(),
	};
}

export function extractFlipkartCardId(el: Element): string | null {
	const dataId = el.getAttribute("data-id")?.trim();
	if (dataId && /^[a-z0-9_-]{4,64}$/i.test(dataId)) {
		return dataId;
	}
	const link = el.matches('a[href*="/p/"]')
		? (el as HTMLAnchorElement)
		: el.querySelector<HTMLAnchorElement>('a[href*="/p/"]');
	const href = link?.getAttribute("href");
	return href ? extractFlipkartProductIdFromHref(href) : null;
}

export function findFlipkartCardPriceElement(card: Element): HTMLElement | null {
	const leaves = card.querySelectorAll<HTMLElement>("div, span");
	for (const leaf of leaves) {
		if (leaf.children.length > 3) {
			continue;
		}
		const text = leaf.textContent?.trim() ?? "";
		if (RUPEE_LEAF_PATTERN.test(text)) {
			return leaf;
		}
	}
	return null;
}

export function findFlipkartCardElements(
	root: ParentNode,
	capturedIds: Set<string>,
): Element[] {
	const matched: Element[] = [];
	const seen = new Set<Element>();

	for (const card of root.querySelectorAll('[data-id]')) {
		if (!card.querySelector('a[href*="/p/"]')) {
			continue;
		}
		const pid = extractFlipkartCardId(card);
		if (!pid || capturedIds.has(pid)) {
			continue;
		}
		seen.add(card);
		matched.push(card);
	}

	if (matched.length > 0) {
		return matched;
	}

	for (const link of root.querySelectorAll<HTMLAnchorElement>('a[href*="/p/"]')) {
		const href = link.getAttribute("href") ?? "";
		if (NON_PRODUCT_P_PATH_PATTERN.test(href)) {
			continue;
		}
		if (link.closest('[data-daam-pdp-price="1"]')) {
			continue;
		}
		let container: Element | null = link.closest("[data-id]");
		if (!container) {
			container = findFlipkartCardPriceElement(link) ? link : link.parentElement;
		}
		if (!container || seen.has(container)) {
			continue;
		}
		if (container.querySelector('[data-daam-pdp-price="1"]')) {
			continue;
		}
		if (!findFlipkartCardPriceElement(container)) {
			continue;
		}
		const pid = extractFlipkartCardId(container);
		if (!pid || capturedIds.has(pid)) {
			continue;
		}
		seen.add(container);
		matched.push(container);
	}

	return matched;
}

export function extractFlipkartCardFallback(
	card: Element,
): ProductIngestItem | null {
	const productId = extractFlipkartCardId(card);
	if (!productId) {
		return null;
	}

	const priceEl = findFlipkartCardPriceElement(card);
	const priceText = priceEl?.textContent?.trim() ?? card.textContent ?? "";
	const priceMatch = priceText.match(RUPEE_INLINE_PATTERN);
	const dealPrice = priceMatch?.[1] ? parsePositiveInt(priceMatch[1]) : null;
	if (!dealPrice) {
		return null;
	}

	const link = card.matches('a[href*="/p/"]')
		? (card as HTMLAnchorElement)
		: card.querySelector<HTMLAnchorElement>('a[href*="/p/"]');
	const imgAlt = card.querySelector("img")?.getAttribute("alt")?.trim();
	const candidateAlt =
		imgAlt && imgAlt.toLowerCase() !== "image" ? imgAlt : null;
	let textTitle: string | null = null;
	for (const el of card.querySelectorAll<HTMLElement>(
		'div[font^="default-fk-font"], div[font="s"], div, span',
	)) {
		if (el.children.length > 0) {
			continue;
		}
		const text = el.textContent?.trim() ?? "";
		if (
			text.length >= 4 &&
			!/^₹[\d,]+$/.test(text) &&
			!/^[\d,]+$/.test(text) &&
			!/^\d+%\s*(?:off)?$/i.test(text) &&
			!/^grwm$/i.test(text)
		) {
			textTitle = text;
			break;
		}
	}
	const title =
		link?.getAttribute("title")?.trim() ||
		candidateAlt ||
		textTitle ||
		link?.textContent?.trim() ||
		null;
	if (!title || title.length < 3) {
		return null;
	}

	const imageUrl = resolveFlipkartImageUrl(
		card.querySelector("img")?.getAttribute("src"),
	);
	const attributes = parseFlipkartAttributes(title);

	return {
		productId,
		title,
		dealPrice,
		currency: "INR",
		inStock: true,
		source: "search",
		...(imageUrl ? { imageUrl } : {}),
		...(attributes ? { attributes } : {}),
		timestamp: Date.now(),
	};
}

const SAFE_CITY_ALLOWLIST = [
	"navi mumbai",
	"new delhi",
	"bengaluru",
	"bangalore",
	"hyderabad",
	"ahmedabad",
	"chandigarh",
	"coimbatore",
	"faridabad",
	"ghaziabad",
	"gurugram",
	"guwahati",
	"jabalpur",
	"jalandhar",
	"jamshedpur",
	"jodhpur",
	"kolkata",
	"lucknow",
	"ludhiana",
	"madurai",
	"mangalore",
	"mumbai",
	"mysuru",
	"nagpur",
	"nashik",
	"noida",
	"patna",
	"pune",
	"raipur",
	"rajkot",
	"ranchi",
	"surat",
	"thane",
	"vadodara",
	"varanasi",
	"vijayawada",
	"visakhapatnam",
	"chennai",
	"delhi",
	"indore",
	"jaipur",
	"kanpur",
	"kochi",
	"kota",
	"bhopal",
	"amritsar",
	"gurgaon",
	"vashi",
] as const;

export function getFlipkartLocationKey(doc: Document): string | null {
	try {
		const mypin = window.localStorage?.getItem("mypin")?.trim();
		if (mypin && /^[1-9]\d{5}$/.test(mypin)) {
			return `pin-${mypin}`;
		}
	} catch {
		// localStorage may be unavailable or restricted in sandboxed contexts
	}

	const candidates = doc.querySelectorAll(
		'[data-testid*="pincode"], [data-testid*="location"], [aria-label*="Deliver"], header button, header span, nav button, nav span',
	);
	const headerDeliveryTexts: string[] = [];
	for (const node of candidates) {
		const text = node.textContent?.trim() ?? "";
		if (text.length === 0 || text.length > 160) {
			continue;
		}
		const isExplicit = node.matches(
			'[data-testid*="pincode"], [data-testid*="location"], [aria-label*="Deliver"]',
		);
		if (!isExplicit && !/deliver|pincode|minutes|location/i.test(text)) {
			continue;
		}
		headerDeliveryTexts.push(text);
		const match = text.match(PINCODE_PATTERN);
		if (match?.[1]) {
			// LocationKeySchema restricts locationKey to [a-z0-9_-]+ (no colons).
			return `pin-${match[1]}`;
		}
	}

	for (const text of headerDeliveryTexts) {
		const lower = text.toLowerCase();
		for (const city of SAFE_CITY_ALLOWLIST) {
			const escaped = city.replace(/\s+/g, "\\s+");
			if (new RegExp(`\\b${escaped}\\b`, "i").test(lower)) {
				const candidate = `loc-${city.replace(/\s+/g, "-")}`;
				if (LocationKeySchema.safeParse(candidate).success) {
					return candidate;
				}
			}
		}
	}
	return null;
}
