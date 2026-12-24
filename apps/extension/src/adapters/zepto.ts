import {
	normalizeRoutePattern,
	type ExclusionsConfig,
	type ProductIngestItem,
	type ProductPayload,
} from "@daam/contracts";
import type { BridgePayloadEvent } from "../bridge/isolatedBridge";
import { isPrivatePath } from "../bridge/privacyGuard";
import { isExcludedUrl } from "../config/exclusionLoader";
import {
	extractQuickCommerceCardFallback,
	extractQuickCommercePdpFallback,
	extractSafeLocationKey,
	findLeafRupeePriceElement,
	markCardPriceElement,
	normalizePriceRupees,
	parseQuickCommercePackAttributes,
	resolveHttpsImageUrl,
} from "../extractors/quickCommerceData";
import type {
	BridgeParseResult,
	CarouselSelectors,
	PageType,
	PlatformAdapter,
} from "../harvesting/platformAdapter";
import { DEFAULT_PII_BLOCKLIST_SELECTORS } from "../utils/domPruner";

const MAX_CACHE = 200;
const LOCATION_SELECTORS = [
	'[data-testid*="address"]',
	'[data-testid*="location"]',
	'header button[aria-label*="location" i]',
];

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | null {
	if (typeof value !== "string") {
		return null;
	}
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}

function isZeptoHost(hostname: string): boolean {
	const lower = hostname.toLowerCase();
	return (
		lower === "zeptonow.com" ||
		lower.endsWith(".zeptonow.com") ||
		lower === "zepto.com" ||
		lower.endsWith(".zepto.com")
	);
}

export function extractZeptoProductId(url: URL): string | null {
	const match = url.pathname.match(/\/pn\/[^/]+\/pvid\/([a-z0-9_-]+)/i);
	if (match?.[1]) {
		return match[1];
	}
	const pvid = url.searchParams.get("pvid")?.trim();
	return pvid && /^[a-z0-9_-]{3,64}$/i.test(pvid) ? pvid : null;
}

function extractZeptoIdFromHref(href: string): string | null {
	if (!href) {
		return null;
	}
	try {
		return extractZeptoProductId(new URL(href, "https://www.zeptonow.com"));
	} catch {
		return null;
	}
}

export class ZeptoAdapter implements PlatformAdapter {
	readonly platform = "zepto" as const;
	readonly vertical = "quick_commerce" as const;

	private readonly cachedItems = new Map<string, ProductIngestItem>();
	private readonly cachedPdps = new Map<string, ProductPayload>();

	matchesUrl(url: URL): boolean {
		return isZeptoHost(url.hostname);
	}

	isExcluded(url: URL, exclusions: ExclusionsConfig): boolean {
		if (!this.matchesUrl(url)) {
			return true;
		}
		if (isPrivatePath(url.href)) {
			return true;
		}
		return isExcludedUrl(url.href, exclusions);
	}

	classifyPage(url: URL, _doc: Document): PageType {
		if (!this.matchesUrl(url)) {
			return "excluded";
		}
		if (/\/pn\/[^/]+\/pvid\/[a-z0-9_-]+/i.test(url.pathname)) {
			return "pdp";
		}
		const lower = url.pathname.toLowerCase();
		if (
			lower === "/" ||
			lower.startsWith("/search") ||
			lower.startsWith("/cn/") ||
			lower.startsWith("/categories") ||
			lower.startsWith("/pip/")
		) {
			return "listing";
		}
		return "listing";
	}

	normalizeRoutePattern(url: URL): string {
		return normalizeRoutePattern(this.platform, url.pathname);
	}

	getProtectedContainerSelector(): string | null {
		return null;
	}

	getPriceSelectors(pageType: "pdp" | "listing"): string[] {
		return pageType === "listing"
			? ['[data-daam-price="1"]', 'a[href*="/pn/"]']
			: ["h1"];
	}

	getSearchCardSelectors(): string[] {
		return ['a[href*="/pn/"][href*="/pvid/"]', '[data-testid*="product-card"]'];
	}

	getCompiledCardSelector(): string {
		return 'a[href*="/pn/"][href*="/pvid/"], [data-testid*="product-card"]';
	}

	getCarouselSelectors(): CarouselSelectors | null {
		return null;
	}

	extractProductIdFromUrl(url: URL): string | null {
		return extractZeptoProductId(url);
	}

	extractCardProductId(el: Element): string | null {
		const link = el.matches('a[href*="/pn/"]')
			? (el as HTMLAnchorElement)
			: el.querySelector<HTMLAnchorElement>('a[href*="/pn/"]');
		const href = link?.getAttribute("href") ?? "";
		return extractZeptoIdFromHref(href);
	}

	extractPdp(doc: Document): ProductPayload | null {
		const url = new URL(doc.location?.href ?? window.location.href);
		const pid = extractZeptoProductId(url);
		const cached = pid ? this.cachedPdps.get(pid) ?? null : null;
		const scope = doc.querySelector("main") ?? doc.body;
		const pdpPriceEl = scope ? findLeafRupeePriceElement(scope) : null;
		if (pdpPriceEl && !pdpPriceEl.hasAttribute("data-daam-pdp-price")) {
			pdpPriceEl.setAttribute("data-daam-pdp-price", "1");
		}
		return extractQuickCommercePdpFallback(
			doc,
			url,
			this.platform,
			pid,
			cached,
			this.getLocationKey(doc) ?? undefined,
		);
	}

	extractSearchCard(el: Element): ProductIngestItem | null {
		const pid = this.extractCardProductId(el);
		if (!pid) {
			return null;
		}
		markCardPriceElement(el);
		return (
			this.cachedItems.get(pid) ??
			extractQuickCommerceCardFallback(el, 'a[href*="/pn/"]', extractZeptoIdFromHref)
		);
	}

	extractCarouselCard(_el: Element): ProductIngestItem | null {
		return null;
	}

	findAnchorFallbackCards(root: ParentNode, capturedIds: Set<string>): Element[] {
		const matched: Element[] = [];
		for (const link of root.querySelectorAll<HTMLAnchorElement>('a[href*="/pn/"][href*="/pvid/"]')) {
			const pid = extractZeptoIdFromHref(link.getAttribute("href") ?? "");
			if (!pid || capturedIds.has(pid)) {
				continue;
			}
			matched.push(link);
		}
		return matched;
	}

	extractAnchorFallbackCard(el: Element): ProductIngestItem | null {
		return this.extractSearchCard(el);
	}

	getSnapshotScopeSelectors(pageType: "pdp" | "listing"): string[] {
		return pageType === "pdp" ? ["main", "h1"] : ["main", 'a[href*="/pn/"]'];
	}

	getPiiExcludeSelectors(): string[] {
		return [...DEFAULT_PII_BLOCKLIST_SELECTORS];
	}

	getPdpChipAnchorSelectors(): string[] {
		return ['[data-daam-pdp-price="1"]', "h1"];
	}

	getPdpWatchRootSelectors(): string[] {
		return ['[data-daam-pdp-price="1"]', "h1", "main"];
	}

	getLocationKey(doc: Document): string | null {
		return extractSafeLocationKey(doc, LOCATION_SELECTORS) ?? null;
	}

	parseNetworkPayload(event: BridgePayloadEvent): BridgeParseResult | null {
		return this.parsePayload(event.payload, event.url);
	}

	parseHydrationPayload(
		_globalKey: string,
		payload: unknown,
		url: URL,
	): BridgeParseResult | null {
		return this.parsePayload(payload, url.href);
	}

	private parsePayload(payload: unknown, urlString: string): BridgeParseResult | null {
		if (!isRecord(payload)) {
			return null;
		}
		const items: ProductIngestItem[] = [];
		const seenIds = new Set<string>();
		const visited = new Set<unknown>();

		const visit = (node: unknown, depth: number): void => {
			if (depth > 10 || node === null || typeof node !== "object" || visited.has(node)) {
				return;
			}
			visited.add(node);
			if (Array.isArray(node)) {
				for (const entry of node) {
					visit(entry, depth + 1);
				}
				return;
			}
			const rec = node as UnknownRecord;
			const variant = isRecord(rec.productVariant) ? rec.productVariant : null;
			const product = isRecord(rec.product) ? rec.product : null;
			const pid =
				asString(variant?.id) ??
				asString(rec.objectID) ??
				asString(rec.productVariantId) ??
				(product && isRecord(rec.pricing) ? asString(rec.id) : null);

			const title =
				asString(product?.name) ??
				asString(variant?.name) ??
				(variant ? asString(rec.name) : null);
			const pricingData = isRecord(rec.pricingData) ? rec.pricingData : null;
			const pricingEntityPrices = Array.isArray(pricingData?.pricingEntityPrices)
				? pricingData.pricingEntityPrices.filter(isRecord)
				: [];
			const rawPrice =
				rec.superSaverSellingPrice ??
				pricingEntityPrices[0]?.discountedSellingPrice ??
				rec.discountedSellingPrice ??
				rec.sellingPrice ??
				variant?.sellingPrice;
			const rawMrp = rec.mrp ?? variant?.mrp;

			if (pid && title && rawPrice !== undefined) {
				const dealPrice = normalizePriceRupees(rawPrice, "paise");
				if (dealPrice && !seenIds.has(pid)) {
					seenIds.add(pid);
					const mrp = rawMrp !== undefined ? normalizePriceRupees(rawMrp, "paise") : null;
					const packText =
						asString(variant?.formattedPacksize) ??
						(typeof variant?.weightInGms === "number"
							? `${variant.weightInGms} g`
							: title);
					const attributes = parseQuickCommercePackAttributes(packText);
					const brand = asString(product?.brand) ?? asString(rec.brand);
					const images = Array.isArray(variant?.images)
						? variant.images
						: Array.isArray(product?.images)
							? product.images
							: [];
					const firstImg = isRecord(images[0])
						? resolveHttpsImageUrl(images[0].path ?? images[0].url)
						: null;
					const outOfStock = rec.outOfStock === true || variant?.outOfStock === true;
					const qty =
						typeof rec.availableQuantity === "number"
							? rec.availableQuantity
							: typeof variant?.availableQuantity === "number"
								? variant.availableQuantity
								: undefined;
					const inStock = !outOfStock && (qty === undefined || qty > 0);

					const item: ProductIngestItem = {
						productId: pid,
						title,
						dealPrice,
						...(mrp && dealPrice <= mrp * 1.05 ? { mrp } : {}),
						currency: "INR",
						inStock,
						source: "search",
						...(firstImg ? { imageUrl: firstImg } : {}),
						...(attributes ? { attributes } : {}),
						timestamp: Date.now(),
					};
					items.push(item);
					if (this.cachedItems.size >= MAX_CACHE) {
						const oldest = this.cachedItems.keys().next().value;
						if (oldest) {
							this.cachedItems.delete(oldest);
						}
					}
					this.cachedItems.set(pid, item);
				}
			}

			for (const value of Object.values(rec)) {
				visit(value, depth + 1);
			}
		};

		visit(payload, 0);

		let pdp: ProductPayload | null = null;
		try {
			const parsedUrl = new URL(urlString, "https://www.zeptonow.com");
			const windowPdpId =
				typeof window !== "undefined"
					? extractZeptoProductId(new URL(window.location.href))
					: null;
			const pdpId = extractZeptoProductId(parsedUrl) ?? windowPdpId;
			const match = pdpId ? items.find((item) => item.productId === pdpId) : items[0];
			if (pdpId && match && match.dealPrice && match.dealPrice > 0) {
				const nextPdp: ProductPayload = {
					platform: this.platform,
					productId: match.productId,
					title: match.title,
					dealPrice: match.dealPrice,
					...(match.mrp ? { mrp: match.mrp } : {}),
					currency: "INR",
					inStock: match.inStock,
					...(match.imageUrl ? { imageUrl: match.imageUrl } : {}),
					...(match.attributes ? { attributes: match.attributes } : {}),
					extractionMethod: "main_state",
					timestamp: Date.now(),
				};
				pdp = nextPdp;
				this.cachedPdps.set(nextPdp.productId, nextPdp);
			}
		} catch {
			// Ignore URL parse issues.
		}

		return pdp || items.length > 0 ? { ...(pdp ? { pdp } : {}), items } : null;
	}
}
