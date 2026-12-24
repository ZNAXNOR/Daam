import {
	ProductAttributesSchema,
	type ProductAttributes,
	type ProductIngestItem,
	type ProductPayload,
	type StorePlatform,
} from "@daam/contracts";
import { extractPrimaryJsonLdProduct } from "./jsonLd";
import {
	extractSafeLocationKey,
	markCardPriceElement,
	normalizePriceRupees,
	parseQuickCommercePackAttributes,
	resolveHttpsImageUrl,
} from "./quickCommerceData";

const CONTAINER_PACK_PATTERN =
	/\b(?:strip|bottle|tube|pack|jar|box|vial|sachet)\s+of\s+(\d+(?:\.\d+)?)\s*(tablets?|tabs?|capsules?|caps?|strips?|ml|l|g|gm|gms|grams?|pcs|pc|pieces?)?\b/i;
const PARAMETER_COUNT_PATTERN =
	/\b(?:includes?\s+)?(\d{1,4})\s*(?:tests?|parameters?)(?:\s+included)?\b/i;
const REPORT_HOURS_PATTERN =
	/\breports?\s+(?:in|within)\s+(\d{1,3})\s*(hours?|hrs?|days?)\b/i;
const SAME_DAY_PATTERN = /\bsame\s*day(?:\s+reports?)?\b/i;
const RUPEE_LEAF_PATTERN = /^₹\s?([\d,]+(?:\.\d{1,2})?)$/;
const RUPEE_INLINE_PATTERN = /₹\s?([\d,]+(?:\.\d{1,2})?)/;

function normalizePharmaUnit(rawUnit: string | undefined): ProductAttributes["unit"] {
	const lower = (rawUnit ?? "").toLowerCase();
	if (lower.startsWith("cap")) {
		return "caps";
	}
	if (lower.startsWith("strip")) {
		return "strips";
	}
	if (lower === "ml") {
		return "ml";
	}
	if (lower === "l") {
		return "l";
	}
	if (lower === "g" || lower === "gm" || lower === "gms" || lower.startsWith("gram")) {
		return "g";
	}
	if (lower.startsWith("tab")) {
		return "tabs";
	}
	if (lower.startsWith("pc") || lower.startsWith("piece")) {
		return "pcs";
	}
	return "tabs";
}

export function normalizeSaltComposition(
	saltText?: string | null,
): string | undefined {
	if (!saltText) {
		return undefined;
	}
	const collapsed = saltText.replace(/\s+/g, " ").trim();
	if (!collapsed) {
		return undefined;
	}
	return collapsed.slice(0, 160);
}

export function parsePharmaAttributes(
	text: string,
	saltText?: string | null,
	subStore?: string,
): ProductAttributes | undefined {
	let packAttrs: ProductAttributes | undefined;

	const containerMatch = text.match(CONTAINER_PACK_PATTERN);
	if (containerMatch?.[1]) {
		const unitQty = Number.parseFloat(containerMatch[1]);
		const unit = normalizePharmaUnit(containerMatch[2]);
		if (Number.isFinite(unitQty) && unitQty > 0) {
			packAttrs = {
				packSize: `${containerMatch[1]} ${unit}`.slice(0, 64),
				unitQty,
				unit,
			};
		}
	}

	if (!packAttrs) {
		packAttrs = parseQuickCommercePackAttributes(text);
	}

	const saltComposition = normalizeSaltComposition(saltText);
	const merged: ProductAttributes = {
		...(packAttrs ?? {}),
		...(saltComposition ? { saltComposition } : {}),
		...(subStore ? { subStore: subStore.slice(0, 48) } : {}),
	};

	if (Object.keys(merged).length === 0) {
		return undefined;
	}
	const parsed = ProductAttributesSchema.safeParse(merged);
	return parsed.success ? parsed.data : undefined;
}

export function parseLabTestAttributes(
	text: string,
	labPartner?: string,
	subStore = "labs",
): ProductAttributes | undefined {
	let parameterCount: number | undefined;
	const paramMatch = text.match(PARAMETER_COUNT_PATTERN);
	if (paramMatch?.[1]) {
		const count = Number.parseInt(paramMatch[1], 10);
		if (Number.isSafeInteger(count) && count >= 1 && count <= 1000) {
			parameterCount = count;
		}
	}

	let reportHours: number | undefined;
	const hoursMatch = text.match(REPORT_HOURS_PATTERN);
	if (hoursMatch?.[1] && hoursMatch[2]) {
		const value = Number.parseInt(hoursMatch[1], 10);
		if (Number.isFinite(value) && value > 0) {
			const rawHours = hoursMatch[2].toLowerCase().startsWith("day")
				? value * 24
				: value;
			reportHours = Math.min(720, Math.max(1, rawHours));
		}
	} else if (SAME_DAY_PATTERN.test(text)) {
		reportHours = 12;
	}

	const cleanPartner = labPartner?.replace(/\s+/g, " ").trim().slice(0, 64);
	const merged: ProductAttributes = {
		...(parameterCount !== undefined
			? {
					parameterCount,
					unitQty: parameterCount,
					unit: "tests" as const,
				}
			: {}),
		...(reportHours !== undefined ? { reportHours } : {}),
		...(cleanPartner ? { labPartner: cleanPartner } : {}),
		...(subStore ? { subStore: subStore.slice(0, 48) } : {}),
	};

	if (Object.keys(merged).length === 0) {
		return undefined;
	}
	const parsed = ProductAttributesSchema.safeParse(merged);
	return parsed.success ? parsed.data : undefined;
}

export function extractNumericOrSlugIdFromUrl(
	url: URL,
	numericPattern: RegExp,
): string | null {
	const match = url.pathname.match(numericPattern);
	if (match?.[1]) {
		return match[1];
	}
	const segments = url.pathname.split("/").filter(Boolean);
	const last = segments[segments.length - 1]?.trim();
	return last && /^[a-z0-9_-]{2,96}$/i.test(last) ? last : null;
}

export function extractPharmaLabPdpFallback(
	doc: Document,
	platform: StorePlatform,
	productId: string | null,
	options: {
		cachedPdp?: ProductPayload | null;
		isLab?: boolean;
		labPartner?: string;
		subStore?: string;
		locationSelectors?: readonly string[];
	} = {},
): ProductPayload | null {
	const resolvedId = productId ?? options.cachedPdp?.productId ?? null;
	if (!resolvedId) {
		return null;
	}

	const jsonLd = extractPrimaryJsonLdProduct(doc);
	const h1Title = doc.querySelector("h1")?.textContent?.trim();
	const ogTitle = doc
		.querySelector<HTMLMetaElement>('meta[property="og:title"]')
		?.content?.trim();
	const title =
		options.cachedPdp?.title ??
		jsonLd?.title ??
		(h1Title && h1Title.length > 0 ? h1Title : null) ??
		(ogTitle && ogTitle.length > 0 ? ogTitle : null);
	if (!title) {
		return null;
	}

	let domDealPrice: number | null = null;
	let domMrp: number | null = null;
	const scope = doc.querySelector("main") ?? doc.body;
	if (scope) {
		const prices: number[] = [];
		for (const el of scope.querySelectorAll("div, span, p, strong")) {
			if (el.children.length > 0) {
				continue;
			}
			const match = (el.textContent?.trim() ?? "").match(RUPEE_LEAF_PATTERN);
			const val = match?.[1] ? normalizePriceRupees(match[1]) : null;
			if (val) {
				prices.push(val);
			}
			if (prices.length >= 4) {
				break;
			}
		}
		domDealPrice = prices[0] ?? null;
		domMrp = prices.find((p) => domDealPrice !== null && p > domDealPrice) ?? null;
	}

	const dealPrice = options.cachedPdp?.dealPrice ?? jsonLd?.dealPrice ?? domDealPrice;
	if (!dealPrice || dealPrice <= 0) {
		return null;
	}

	const candidateMrp = options.cachedPdp?.mrp ?? jsonLd?.mrp ?? domMrp ?? null;
	const mrp =
		candidateMrp !== null && dealPrice <= candidateMrp * 1.05 ? candidateMrp : null;
	const inStock =
		options.cachedPdp?.inStock ??
		jsonLd?.inStock ??
		!/\b(out of stock|sold out|currently unavailable)\b/i.test(
			scope?.textContent ?? "",
		);
	const imageUrl =
		options.cachedPdp?.imageUrl ?? resolveHttpsImageUrl(jsonLd?.imageUrl);
	const scopeText = `${title} ${scope?.textContent?.slice(0, 600) ?? ""}`;
	const attributes =
		options.cachedPdp?.attributes ??
		(options.isLab
			? parseLabTestAttributes(scopeText, options.labPartner, options.subStore)
			: parsePharmaAttributes(title, undefined, options.subStore));
	const locationKey =
		options.cachedPdp?.locationKey ??
		(options.locationSelectors
			? extractSafeLocationKey(doc, options.locationSelectors)
			: undefined);

	return {
		platform,
		productId: resolvedId,
		title,
		dealPrice,
		...(mrp ? { mrp } : {}),
		currency: jsonLd?.currency ?? "INR",
		inStock,
		...(options.cachedPdp?.brand ?? jsonLd?.brand
			? { brand: options.cachedPdp?.brand ?? jsonLd?.brand ?? undefined }
			: {}),
		...(imageUrl ? { imageUrl } : {}),
		...(attributes ? { attributes } : {}),
		...(locationKey ? { locationKey } : {}),
		extractionMethod: options.cachedPdp
			? options.cachedPdp.extractionMethod
			: jsonLd?.dealPrice
				? "ld_json"
				: "dom_selector",
		timestamp: Date.now(),
	};
}

export function extractPharmaLabCardFallback(
	card: Element,
	linkSelector: string,
	extractIdFromHref: (href: string) => string | null,
	options: {
		isLab?: boolean;
		labPartner?: string;
		subStore?: string;
	} = {},
): ProductIngestItem | null {
	const link = card.matches(linkSelector)
		? (card as HTMLAnchorElement)
		: card.querySelector<HTMLAnchorElement>(linkSelector);
	const href = link?.getAttribute("href") ?? "";
	const productId = extractIdFromHref(href);
	if (!productId) {
		return null;
	}

	const priceEl = markCardPriceElement(card);
	const priceText = priceEl?.textContent?.trim() ?? card.textContent ?? "";
	const priceMatch = priceText.match(RUPEE_INLINE_PATTERN);
	const dealPrice = priceMatch?.[1] ? normalizePriceRupees(priceMatch[1]) : null;
	if (!dealPrice) {
		return null;
	}

	const title =
		card.querySelector("img")?.getAttribute("alt")?.trim() ||
		link?.getAttribute("title")?.trim() ||
		card.querySelector("h2, h3, h4")?.textContent?.trim() ||
		link?.textContent?.trim() ||
		null;
	if (!title || title.length < 2) {
		return null;
	}

	const imageUrl = resolveHttpsImageUrl(
		card.querySelector("img")?.getAttribute("src"),
	);
	const cardText = `${title} ${card.textContent ?? ""}`;
	const attributes = options.isLab
		? parseLabTestAttributes(cardText, options.labPartner, options.subStore)
		: parsePharmaAttributes(title, undefined, options.subStore);

	return {
		productId,
		title,
		dealPrice,
		currency: "INR",
		inStock: !/\b(out of stock|sold out|currently unavailable)\b/i.test(cardText),
		source: "search",
		...(imageUrl ? { imageUrl } : {}),
		...(attributes ? { attributes } : {}),
		timestamp: Date.now(),
	};
}
