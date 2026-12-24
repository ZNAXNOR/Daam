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
	getInMemorySiteConfig,
	resolveSubStoreContext,
} from "../config/siteRegistryLoader";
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
const BIGBASKET_PRIVACY_PATTERNS: RegExp[] = [
	/\/(basket|member|checkout|orders?|account|address|wallet|login|payment)\b/i,
];
const LOCATION_SELECTORS = [
	'[data-testid*="location"]',
	'[data-testid*="address"]',
	'[data-testid*="pincode"]',
	'[aria-label*="location" i]',
	'[aria-label*="deliver" i]',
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

export function isBigBasketHost(hostname: string): boolean {
	const lower = hostname.toLowerCase();
	return lower === "bigbasket.com" || lower.endsWith(".bigbasket.com");
}

export function isBbNowUrl(url: URL): boolean {
	if (!isBigBasketHost(url.hostname)) {
		return false;
	}
	const bbConfig = getInMemorySiteConfig("bigbasket");
	if (bbConfig) {
		return resolveSubStoreContext(bbConfig, url).platform === "bbnow";
	}
	return /\/(bbnow|now)(\/|$)/i.test(url.pathname);
}

export function extractBigBasketProductId(url: URL): string | null {
	const match = url.pathname.match(/\/pd\/([a-z0-9_-]+)/i);
	return match?.[1] ?? null;
}

function extractBigBasketIdFromHref(href: string): string | null {
	if (!href) {
		return null;
	}
	try {
		return extractBigBasketProductId(new URL(href, "https://www.bigbasket.com"));
	} catch {
		return null;
	}
}

function findBigBasketCardContainer(el: Element, productId: string): Element {
	let current: Element | null = el;
	for (let depth = 0; depth < 6 && current; depth += 1) {
		const pdLinks = current.querySelectorAll('a[href*="/pd/"]');
		const uniqueIds = new Set<string>();
		for (const link of pdLinks) {
			const id = extractBigBasketIdFromHref(link.getAttribute("href") ?? "");
			if (id) {
				uniqueIds.add(id);
			}
		}
		if (uniqueIds.size > 1) {
			break;
		}
		if (uniqueIds.has(productId) && findLeafRupeePriceElement(current)) {
			return current;
		}
		current = current.parentElement;
	}
	return el;
}

abstract class BaseBigBasketAdapter implements PlatformAdapter {
	abstract readonly platform: "bigbasket" | "bbnow";
	readonly vertical = "quick_commerce" as const;

	private readonly cachedItems = new Map<string, ProductIngestItem>();
	private readonly cachedPdps = new Map<string, ProductPayload>();

	abstract matchesUrl(url: URL): boolean;

	isExcluded(url: URL, exclusions: ExclusionsConfig): boolean {
		if (!isBigBasketHost(url.hostname)) {
			return true;
		}
		if (isPrivatePath(url.href)) {
			return true;
		}
		if (BIGBASKET_PRIVACY_PATTERNS.some((pattern) => pattern.test(url.pathname))) {
			return true;
		}
		return isExcludedUrl(url.href, exclusions);
	}

	classifyPage(url: URL, _doc: Document): PageType {
		if (!this.matchesUrl(url)) {
			return "excluded";
		}
		if (/^\/pd\/[a-z0-9_-]+/i.test(url.pathname)) {
			return "pdp";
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
			? ['[data-daam-price="1"]', 'a[href*="/pd/"]']
			: ["h1"];
	}

	getSearchCardSelectors(): string[] {
		return ['a[href*="/pd/"]'];
	}

	getCompiledCardSelector(): string {
		return 'a[href*="/pd/"]';
	}

	getCarouselSelectors(): CarouselSelectors | null {
		return null;
	}

	extractProductIdFromUrl(url: URL): string | null {
		return extractBigBasketProductId(url);
	}

	extractCardProductId(el: Element): string | null {
		const link = el.matches('a[href*="/pd/"]')
			? (el as HTMLAnchorElement)
			: el.querySelector<HTMLAnchorElement>('a[href*="/pd/"]');
		const href = link?.getAttribute("href") ?? "";
		return extractBigBasketIdFromHref(href);
	}

	extractPdp(doc: Document): ProductPayload | null {
		const url = new URL(doc.location?.href ?? window.location.href);
		const pid = extractBigBasketProductId(url);
		const cached = pid ? this.cachedPdps.get(pid) ?? null : null;
		const scope = doc.querySelector("main") ?? doc.body;
		const pdpPriceEl = scope ? findLeafRupeePriceElement(scope) : null;
		if (pdpPriceEl && !pdpPriceEl.hasAttribute("data-daam-pdp-price")) {
			pdpPriceEl.setAttribute("data-daam-pdp-price", "1");
		}
		const payload = extractQuickCommercePdpFallback(
			doc,
			url,
			this.platform,
			pid,
			cached,
			this.getLocationKey(doc) ?? undefined,
		);
		if (!payload) {
			return null;
		}
		return this.platform === "bbnow"
			? { ...payload, attributes: { ...payload.attributes, subStore: "bbnow" } }
			: payload;
	}

	extractSearchCard(el: Element): ProductIngestItem | null {
		const pid = this.extractCardProductId(el);
		if (!pid) {
			return null;
		}
		const cardContainer = findBigBasketCardContainer(el, pid);
		markCardPriceElement(cardContainer);
		const item =
			this.cachedItems.get(pid) ??
			extractQuickCommerceCardFallback(
				cardContainer,
				'a[href*="/pd/"]',
				extractBigBasketIdFromHref,
				pid,
			);
		if (!item) {
			return null;
		}
		return this.platform === "bbnow"
			? { ...item, attributes: { ...item.attributes, subStore: "bbnow" } }
			: item;
	}

	extractCarouselCard(_el: Element): ProductIngestItem | null {
		return null;
	}

	findAnchorFallbackCards(root: ParentNode, capturedIds: Set<string>): Element[] {
		const matched: Element[] = [];
		for (const link of root.querySelectorAll<HTMLAnchorElement>('a[href*="/pd/"]')) {
			const pid = extractBigBasketIdFromHref(link.getAttribute("href") ?? "");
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
		return pageType === "pdp" ? ["main", "h1"] : ["main", 'a[href*="/pd/"]'];
	}

	getPiiExcludeSelectors(): string[] {
		return [...DEFAULT_PII_BLOCKLIST_SELECTORS];
	}

	getPrivacyExcludePathPatterns(): RegExp[] {
		return [...BIGBASKET_PRIVACY_PATTERNS];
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
			const pricing = isRecord(rec.pricing) ? rec.pricing : null;
			const discount = pricing && isRecord(pricing.discount) ? pricing.discount : null;
			const primPrice =
				discount && isRecord(discount.prim_price) ? discount.prim_price : null;

			const pid =
				typeof rec.id === "number"
					? String(rec.id)
					: asString(rec.id);
			const title = asString(rec.desc) ?? asString(rec.title);
			const dealPrice = normalizePriceRupees(primPrice?.sp ?? discount?.sp);

			if (pid && title && dealPrice) {
				if (!seenIds.has(pid)) {
					seenIds.add(pid);
					const mrp = normalizePriceRupees(discount?.mrp);
					const availability = isRecord(rec.availability) ? rec.availability : null;
					const availStatus = asString(availability?.avail_status)?.toLowerCase();
					const inStock =
						availStatus !== "000" &&
						availStatus !== "out_of_stock" &&
						availability?.not_for_sale !== true;
					const brandObj = isRecord(rec.brand) ? rec.brand : null;
					const brand = asString(brandObj?.name) ?? asString(rec.brand);
					const images = Array.isArray(rec.images) ? rec.images : [];
					const imgUrl = isRecord(images[0])
						? resolveHttpsImageUrl(images[0].m ?? images[0].l ?? images[0].s)
						: null;
					const packText = asString(rec.w) ?? title;
					const attributes = parseQuickCommercePackAttributes(packText);
					const finalAttributes =
						this.platform === "bbnow"
							? { ...attributes, subStore: "bbnow" }
							: attributes;

					const item: ProductIngestItem = {
						productId: pid,
						title,
						dealPrice,
						...(mrp && dealPrice <= mrp * 1.05 ? { mrp } : {}),
						currency: "INR",
						inStock,
						source: "search",
						...(imgUrl ? { imageUrl: imgUrl } : {}),
						...(finalAttributes ? { attributes: finalAttributes } : {}),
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
			const parsedUrl = new URL(urlString, "https://www.bigbasket.com");
			const pdpId = extractBigBasketProductId(parsedUrl);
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

export class BigBasketAdapter extends BaseBigBasketAdapter {
	readonly platform = "bigbasket" as const;

	matchesUrl(url: URL): boolean {
		return isBigBasketHost(url.hostname) && !isBbNowUrl(url);
	}
}

export class BbNowAdapter extends BaseBigBasketAdapter {
	readonly platform = "bbnow" as const;

	matchesUrl(url: URL): boolean {
		return isBbNowUrl(url);
	}
}
