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
	'[data-testid*="location"]',
	'[data-testid*="address"]',
	"header button",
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

function isSwiggyHost(hostname: string): boolean {
	const lower = hostname.toLowerCase();
	return lower === "swiggy.com" || lower.endsWith(".swiggy.com");
}

export function extractInstamartProductId(url: URL): string | null {
	const match = url.pathname.match(/^\/instamart\/item\/([a-z0-9_-]+)/i);
	return match?.[1] ?? null;
}

function extractInstamartIdFromHref(href: string): string | null {
	if (!href) {
		return null;
	}
	try {
		return extractInstamartProductId(new URL(href, "https://www.swiggy.com"));
	} catch {
		return null;
	}
}

function parseInstamartPriceField(field: unknown): number | null {
	if (isRecord(field)) {
		return normalizePriceRupees(field.units ?? field.value ?? field.amount);
	}
	return normalizePriceRupees(field);
}

export class InstamartAdapter implements PlatformAdapter {
	readonly platform = "instamart" as const;
	readonly vertical = "quick_commerce" as const;

	private readonly cachedItems = new Map<string, ProductIngestItem>();
	private readonly cachedPdps = new Map<string, ProductPayload>();

	matchesUrl(url: URL): boolean {
		return isSwiggyHost(url.hostname) && url.pathname.startsWith("/instamart");
	}

	isExcluded(url: URL, exclusions: ExclusionsConfig): boolean {
		// Strictly exclude all regular Swiggy food-delivery / Dineout routes.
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
		if (/^\/instamart\/item\/[a-z0-9_-]+/i.test(url.pathname)) {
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
			? ['[data-daam-price="1"]', 'a[href*="/instamart/item/"]']
			: ["h1"];
	}

	getSearchCardSelectors(): string[] {
		return ['a[href*="/instamart/item/"]', '[data-testid*="item-card"]'];
	}

	getCompiledCardSelector(): string {
		return 'a[href*="/instamart/item/"], [data-testid*="item-card"]';
	}

	getCarouselSelectors(): CarouselSelectors | null {
		return null;
	}

	extractProductIdFromUrl(url: URL): string | null {
		return extractInstamartProductId(url);
	}

	extractCardProductId(el: Element): string | null {
		const link = el.matches('a[href*="/instamart/item/"]')
			? (el as HTMLAnchorElement)
			: el.querySelector<HTMLAnchorElement>('a[href*="/instamart/item/"]');
		const href = link?.getAttribute("href") ?? "";
		return extractInstamartIdFromHref(href);
	}

	extractPdp(doc: Document): ProductPayload | null {
		const url = new URL(doc.location?.href ?? window.location.href);
		const pid = extractInstamartProductId(url);
		const cached = pid ? this.cachedPdps.get(pid) ?? null : null;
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
			extractQuickCommerceCardFallback(
				el,
				'a[href*="/instamart/item/"]',
				extractInstamartIdFromHref,
			)
		);
	}

	extractCarouselCard(_el: Element): ProductIngestItem | null {
		return null;
	}

	findAnchorFallbackCards(root: ParentNode, capturedIds: Set<string>): Element[] {
		const matched: Element[] = [];
		for (const link of root.querySelectorAll<HTMLAnchorElement>(
			'a[href*="/instamart/item/"]',
		)) {
			const pid = extractInstamartIdFromHref(link.getAttribute("href") ?? "");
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
		return pageType === "pdp"
			? ["main", "h1"]
			: ["main", 'a[href*="/instamart/item/"]'];
	}

	getPiiExcludeSelectors(): string[] {
		return [...DEFAULT_PII_BLOCKLIST_SELECTORS];
	}

	getPdpChipAnchorSelectors(): string[] {
		return ["h1"];
	}

	getPdpWatchRootSelectors(): string[] {
		return ["h1", "main"];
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
			const variations = Array.isArray(rec.variations)
				? rec.variations.filter(isRecord)
				: [];
			const primaryVar = variations[0] ?? (isRecord(rec.variation) ? rec.variation : null);
			const pid =
				asString(primaryVar?.id) ??
				asString(rec.product_id) ??
				(isRecord(rec.price) ? asString(rec.id) : null);
			const title =
				asString(rec.display_name) ??
				asString(primaryVar?.display_name) ??
				(primaryVar ? asString(rec.name) : null);
			const priceObj = isRecord(primaryVar?.price)
				? primaryVar.price
				: isRecord(rec.price)
					? rec.price
					: null;
			const dealPrice = priceObj
				? parseInstamartPriceField(priceObj.offer_price ?? priceObj.store_price ?? priceObj.mrp)
				: null;

			if (pid && title && dealPrice) {
				if (!seenIds.has(pid)) {
					seenIds.add(pid);
					const mrp = priceObj ? parseInstamartPriceField(priceObj.mrp) : null;
					const inStock =
						primaryVar?.in_stock !== false && rec.in_stock !== false;
					const brand = asString(rec.brand) ?? asString(primaryVar?.brand);
					const images = Array.isArray(primaryVar?.images)
						? primaryVar.images
						: Array.isArray(rec.images)
							? rec.images
							: [];
					const imgUrl =
						typeof images[0] === "string"
							? resolveHttpsImageUrl(images[0])
							: isRecord(images[0])
								? resolveHttpsImageUrl(images[0].url)
								: null;
					const packText =
						asString(primaryVar?.quantity) ??
						asString(rec.quantity) ??
						title;
					const attributes = parseQuickCommercePackAttributes(packText);

					const item: ProductIngestItem = {
						productId: pid,
						title,
						dealPrice,
						...(mrp && dealPrice <= mrp * 1.05 ? { mrp } : {}),
						currency: "INR",
						inStock,
						source: "search",
						...(imgUrl ? { imageUrl: imgUrl } : {}),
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
			const parsedUrl = new URL(urlString, "https://www.swiggy.com");
			const pdpId = extractInstamartProductId(parsedUrl);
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
