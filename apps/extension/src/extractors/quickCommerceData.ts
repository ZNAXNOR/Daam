import {
	LocationKeySchema,
	ProductAttributesSchema,
	type ProductAttributes,
	type ProductIngestItem,
	type ProductPayload,
	type StorePlatform,
} from "@daam/contracts";
import { extractPrimaryJsonLdProduct } from "./jsonLd";

const MULTIPACK_PATTERN =
	/\b(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(kg|g|gm|gms|grams?|ml|l|ltr|litres?|liters?|pcs|pc|pieces?|tabs?|tablets?|caps?|capsules?|strips?)\b/i;
const SINGLE_PACK_PATTERN =
	/\b(\d+(?:\.\d+)?)\s*(kg|g|gm|gms|grams?|ml|l|ltr|litres?|liters?|pcs|pc|pieces?|tabs?|tablets?|caps?|capsules?|strips?)\b/i;
const PACK_OF_PATTERN = /\bpack\s+of\s+(\d+)\b/i;
const PINCODE_PATTERN = /\b([1-9]\d{5})\b/;
const RUPEE_LEAF_PATTERN = /^₹\s?([\d,]+(?:\.\d{1,2})?)$/;
const RUPEE_INLINE_PATTERN = /₹\s?([\d,]+(?:\.\d{1,2})?)/;
const STREET_PII_PATTERN =
	/\b(flat|floor|flr|house|h\.?\s*no|plot|block|sector|phase|lane|road|rd|street|st|apt|apartment|tower|building|bldg|near|opp|opposite|behind)\b/i;
const NAV_UI_NOISE_PATTERN =
	/\b(shop|category|categories|login|sign|cart|basket|menu|offers|search|account|home|explore|deals|profile|orders|select\s+location|choose\s+location|enter\s+location|set\s+location|add\s+address|deliver\s+to)\b/i;

function normalizePackUnit(rawUnit: string): ProductAttributes["unit"] | undefined {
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

export function parseQuickCommercePackAttributes(
	text: string,
): ProductAttributes | undefined {
	if (!text) {
		return undefined;
	}

	const multi = text.match(MULTIPACK_PATTERN);
	if (multi?.[1] && multi[2] && multi[3]) {
		const count = Number.parseInt(multi[1], 10);
		const perUnit = Number.parseFloat(multi[2]);
		const unit = normalizePackUnit(multi[3]);
		const unitQty = count * perUnit;
		if (unit && Number.isFinite(unitQty) && unitQty > 0) {
			const candidate = {
				packSize: `${count} x ${multi[2]} ${unit}`.slice(0, 64),
				unitQty,
				unit,
			};
			const parsed = ProductAttributesSchema.safeParse(candidate);
			if (parsed.success) {
				return parsed.data;
			}
		}
	}

	const single = text.match(SINGLE_PACK_PATTERN);
	if (single?.[1] && single[2]) {
		const unitQty = Number.parseFloat(single[1]);
		const unit = normalizePackUnit(single[2]);
		if (unit && Number.isFinite(unitQty) && unitQty > 0) {
			const candidate = {
				packSize: `${single[1]} ${unit}`.slice(0, 64),
				unitQty,
				unit,
			};
			const parsed = ProductAttributesSchema.safeParse(candidate);
			if (parsed.success) {
				return parsed.data;
			}
		}
	}

	const packOf = text.match(PACK_OF_PATTERN);
	if (packOf?.[1]) {
		const unitQty = Number.parseInt(packOf[1], 10);
		if (Number.isFinite(unitQty) && unitQty > 0) {
			const candidate = {
				packSize: `Pack of ${unitQty}`,
				unitQty,
				unit: "pcs" as const,
			};
			const parsed = ProductAttributesSchema.safeParse(candidate);
			if (parsed.success) {
				return parsed.data;
			}
		}
	}

	return undefined;
}

export function normalizePriceRupees(
	value: unknown,
	unitHint: "rupees" | "paise" = "rupees",
): number | null {
	let numeric: number | null = null;
	if (typeof value === "number") {
		numeric = Number.isFinite(value) ? value : null;
	} else if (typeof value === "string") {
		const cleaned = value.replace(/[^0-9.]/g, "");
		if (cleaned.length > 0) {
			const parsed = Number.parseFloat(cleaned);
			numeric = Number.isFinite(parsed) ? parsed : null;
		}
	}
	if (numeric === null || numeric <= 0) {
		return null;
	}
	const inRupees = unitHint === "paise" ? numeric / 100 : numeric;
	const rounded = Math.round(inRupees);
	return rounded > 0 ? rounded : null;
}

export function resolveHttpsImageUrl(raw: unknown): string | null {
	if (typeof raw !== "string") {
		return null;
	}
	let trimmed = raw.trim();
	if (!trimmed) {
		return null;
	}
	if (trimmed.startsWith("//")) {
		trimmed = `https:${trimmed}`;
	} else if (trimmed.startsWith("http://")) {
		trimmed = `https://${trimmed.slice("http://".length)}`;
	}
	try {
		const parsed = new URL(trimmed);
		return parsed.protocol === "https:" ? parsed.toString() : null;
	} catch {
		return null;
	}
}

export function extractSafeLocationKey(
	doc: Document,
	selectors: readonly string[],
): string | undefined {
	for (const selector of selectors) {
		let nodes: NodeListOf<Element>;
		try {
			nodes = doc.querySelectorAll(selector);
		} catch {
			continue;
		}
		for (const node of nodes) {
			const text = node.textContent?.trim() ?? "";
			if (!text || text.length > 80) {
				continue;
			}
			const pinMatch = text.match(PINCODE_PATTERN);
			if (pinMatch?.[1]) {
				const candidate = `pin-${pinMatch[1]}`;
				if (LocationKeySchema.safeParse(candidate).success) {
					return candidate;
				}
			}
			const strippedText = text
				.replace(/^(delivery\s+to|deliver\s+to|delivering\s+to|location)\s*:?\s*/i, "")
				.trim();
			if (!strippedText || STREET_PII_PATTERN.test(text) || NAV_UI_NOISE_PATTERN.test(strippedText) || /\d/.test(text)) {
				continue;
			}
			const cleaned = strippedText
				.split(/[,\-|]/)[0]
				?.trim()
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, "-")
				.replace(/^-+|-+$/g, "")
				.slice(0, 20);
			if (cleaned && cleaned.length >= 3) {
				const candidate = `loc-${cleaned}`;
				if (LocationKeySchema.safeParse(candidate).success) {
					return candidate;
				}
			}
		}
	}
	return undefined;
}

export function findLeafRupeePriceElement(container: ParentNode): HTMLElement | null {
	const leaves = container.querySelectorAll<HTMLElement>("div, span, p, strong");
	for (const leaf of leaves) {
		if (leaf.children.length > 0) {
			continue;
		}
		const text = leaf.textContent?.trim() ?? "";
		if (RUPEE_LEAF_PATTERN.test(text)) {
			return leaf;
		}
	}
	return null;
}

export function markCardPriceElement(card: Element): HTMLElement | null {
	const priceEl = findLeafRupeePriceElement(card);
	if (priceEl && !priceEl.hasAttribute("data-daam-price")) {
		priceEl.setAttribute("data-daam-price", "1");
	}
	return priceEl;
}

export function extractQuickCommerceCardFallback(
	card: Element,
	linkSelector: string,
	extractIdFromHref: (href: string) => string | null,
	explicitProductId?: string | null,
): ProductIngestItem | null {
	const link = card.matches(linkSelector)
		? (card as HTMLAnchorElement)
		: card.querySelector<HTMLAnchorElement>(linkSelector);
	const href = link?.getAttribute("href") ?? "";
	const productId = explicitProductId ?? extractIdFromHref(href);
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
		link?.getAttribute("aria-label")?.trim() ||
		card.querySelector("h2, h3, h4")?.textContent?.trim() ||
		null;
	if (!title || title.length < 2) {
		return null;
	}

	const imageUrl = resolveHttpsImageUrl(
		card.querySelector("img")?.getAttribute("src"),
	);
	const attributes = parseQuickCommercePackAttributes(title);

	return {
		productId,
		title,
		dealPrice,
		currency: "INR",
		inStock: !/\b(out of stock|sold out|currently unavailable)\b/i.test(
			card.textContent ?? "",
		),
		source: "search",
		...(imageUrl ? { imageUrl } : {}),
		...(attributes ? { attributes } : {}),
		timestamp: Date.now(),
	};
}

export function extractQuickCommercePdpFallback(
	doc: Document,
	url: URL,
	platform: StorePlatform,
	productId: string | null,
	cachedPdp?: ProductPayload | null,
	locationKey?: string,
): ProductPayload | null {
	const resolvedId = productId ?? cachedPdp?.productId ?? null;
	if (!resolvedId) {
		return null;
	}

	const jsonLd = extractPrimaryJsonLdProduct(doc);
	const h1Title = doc.querySelector("h1")?.textContent?.trim();
	const ogTitle = doc
		.querySelector<HTMLMetaElement>('meta[property="og:title"]')
		?.content?.trim();
	const docTitle = doc.title?.split("|")[0]?.trim();
	const title =
		cachedPdp?.title ??
		jsonLd?.title ??
		(h1Title && h1Title.length > 0 ? h1Title : null) ??
		(ogTitle && ogTitle.length > 0 ? ogTitle : null) ??
		(docTitle && docTitle.length > 0 ? docTitle : null);
	if (!title) {
		return null;
	}

	let domDealPrice: number | null = null;
	let domMrp: number | null = null;
	const scope = doc.querySelector("main") ?? doc.body;
	if (scope) {
		let dealPriceEl: HTMLElement | null =
			scope.querySelector<HTMLElement>('[data-daam-pdp-price="1"]');
		if (dealPriceEl) {
			const match = (dealPriceEl.textContent?.trim() ?? "").match(RUPEE_INLINE_PATTERN);
			domDealPrice = match?.[1] ? normalizePriceRupees(match[1]) : null;
		}
		if (!domDealPrice) {
			for (const el of scope.querySelectorAll<HTMLElement>("div, span, p, strong")) {
				if (el.children.length > 0) {
					continue;
				}
				const match = (el.textContent?.trim() ?? "").match(RUPEE_LEAF_PATTERN);
				const val = match?.[1] ? normalizePriceRupees(match[1]) : null;
				if (val) {
					dealPriceEl = el;
					domDealPrice = val;
					break;
				}
			}
		}

		if (dealPriceEl && domDealPrice) {
			// Walk up 2-3 ancestor levels from the matched deal price element and only
			// accept struck-through or explicitly MRP-labeled nodes in the same price block.
			let priceContainer: Element | null = dealPriceEl.parentElement;
			for (let depth = 0; depth < 3 && priceContainer && priceContainer !== scope; depth += 1) {
				const candidates = priceContainer.querySelectorAll<HTMLElement>(
					"del, s, div, span, p, strong",
				);
				for (const candidate of candidates) {
					if (candidate === dealPriceEl || candidate.children.length > 0) {
						continue;
					}
					const text = candidate.textContent?.trim() ?? "";
					const match = text.match(RUPEE_INLINE_PATTERN);
					const val = match?.[1] ? normalizePriceRupees(match[1]) : null;
					if (!val || val <= domDealPrice) {
						continue;
					}
					const isMrpLabeled = /\bmrp\b/i.test(text) || /\bmrp\b/i.test(candidate.parentElement?.textContent ?? "");
					const isStrikeTag = candidate.tagName === "DEL" || candidate.tagName === "S" || Boolean(candidate.closest("del, s"));
					const isLineThrough =
						typeof window !== "undefined" &&
						window.getComputedStyle(candidate).textDecorationLine.includes("line-through");
					if (!isStrikeTag && !isLineThrough && !isMrpLabeled) {
						continue;
					}
					if (!isMrpLabeled && val > domDealPrice * 5) {
						continue;
					}
					domMrp = val;
					break;
				}
				if (domMrp !== null) {
					break;
				}
				priceContainer = priceContainer.parentElement;
			}
		}
	}

	const dealPrice = cachedPdp?.dealPrice ?? jsonLd?.dealPrice ?? domDealPrice;
	if (!dealPrice || dealPrice <= 0) {
		return null;
	}

	const candidateMrp = cachedPdp?.mrp ?? jsonLd?.mrp ?? domMrp ?? null;
	const mrp =
		candidateMrp !== null && dealPrice <= candidateMrp * 1.05 ? candidateMrp : null;
	const inStock =
		cachedPdp?.inStock ??
		jsonLd?.inStock ??
		!/\b(out of stock|sold out|currently unavailable)\b/i.test(
			scope?.textContent ?? "",
		);
	const imageUrl =
		cachedPdp?.imageUrl ?? resolveHttpsImageUrl(jsonLd?.imageUrl);
	const attributes =
		cachedPdp?.attributes ?? parseQuickCommercePackAttributes(title);
	const resolvedLocationKey = cachedPdp?.locationKey ?? locationKey;

	return {
		platform,
		productId: resolvedId,
		title,
		dealPrice,
		...(mrp ? { mrp } : {}),
		currency: jsonLd?.currency ?? "INR",
		inStock,
		...(cachedPdp?.brand ?? jsonLd?.brand
			? { brand: cachedPdp?.brand ?? jsonLd?.brand ?? undefined }
			: {}),
		...(imageUrl ? { imageUrl } : {}),
		...(attributes ? { attributes } : {}),
		...(resolvedLocationKey ? { locationKey: resolvedLocationKey } : {}),
		extractionMethod: cachedPdp
			? cachedPdp.extractionMethod
			: jsonLd?.dealPrice
				? "ld_json"
				: "dom_selector",
		timestamp: Date.now(),
	};
}
