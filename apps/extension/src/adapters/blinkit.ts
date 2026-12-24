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

function textFromField(field: unknown): string | null {
	if (isRecord(field)) {
		return asString(field.text);
	}
	return asString(field);
}

function isBlinkitHost(hostname: string): boolean {
	const lower = hostname.toLowerCase();
	return lower === "blinkit.com" || lower.endsWith(".blinkit.com");
}

export function extractBlinkitProductId(url: URL): string | null {
	const match = url.pathname.match(/\/prn\/[^/]+\/prid\/([a-z0-9_-]+)/i);
	if (match?.[1]) {
		return match[1];
	}
	const prid = url.searchParams.get("prid")?.trim();
	return prid && /^[a-z0-9_-]{3,64}$/i.test(prid) ? prid : null;
}

function extractBlinkitIdFromHref(href: string): string | null {
	if (!href) {
		return null;
	}
	try {
		return extractBlinkitProductId(new URL(href, "https://blinkit.com"));
	} catch {
		return null;
	}
}

export class BlinkitAdapter implements PlatformAdapter {
	readonly platform = "blinkit" as const;
	readonly vertical = "quick_commerce" as const;

	private readonly cachedItems = new Map<string, ProductIngestItem>();
	private readonly cachedPdps = new Map<string, ProductPayload>();

	matchesUrl(url: URL): boolean {
		return isBlinkitHost(url.hostname);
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
		if (/\/prn\/[^/]+\/prid\/[a-z0-9_-]+/i.test(url.pathname)) {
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
			? ['[data-daam-price="1"]', 'a[href*="/prn/"]']
			: ["h1"];
	}

	getSearchCardSelectors(): string[] {
		return ['a[href*="/prn/"][href*="/prid/"]', '[data-pf="reset"]'];
	}

	getCompiledCardSelector(): string {
		return 'a[href*="/prn/"][href*="/prid/"], [data-pf="reset"]';
	}

	getCarouselSelectors(): CarouselSelectors | null {
		return null;
	}

	extractProductIdFromUrl(url: URL): string | null {
		return extractBlinkitProductId(url);
	}

	extractCardProductId(el: Element): string | null {
		const link = el.matches('a[href*="/prn/"]')
			? (el as HTMLAnchorElement)
			: el.querySelector<HTMLAnchorElement>('a[href*="/prn/"]');
		const href = link?.getAttribute("href") ?? "";
		return extractBlinkitIdFromHref(href);
	}

	extractPdp(doc: Document): ProductPayload | null {
		const url = new URL(doc.location?.href ?? window.location.href);
		const pid = extractBlinkitProductId(url);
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
			extractQuickCommerceCardFallback(el, 'a[href*="/prn/"]', extractBlinkitIdFromHref)
		);
	}

	extractCarouselCard(_el: Element): ProductIngestItem | null {
		return null;
	}

	findAnchorFallbackCards(root: ParentNode, capturedIds: Set<string>): Element[] {
		const matched: Element[] = [];
		for (const link of root.querySelectorAll<HTMLAnchorElement>('a[href*="/prn/"][href*="/prid/"]')) {
			const pid = extractBlinkitIdFromHref(link.getAttribute("href") ?? "");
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
		return pageType === "pdp" ? ["main", "h1"] : ["main", 'a[href*="/prn/"]'];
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
			if (depth > 12 || node === null || typeof node !== "object" || visited.has(node)) {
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
			const identity = isRecord(rec.identity) ? rec.identity : null;
			const pid =
				asString(rec.product_id) ??
				(typeof rec.product_id === "number" ? String(rec.product_id) : null) ??
				asString(identity?.id) ??
				(typeof identity?.id === "number" ? String(identity.id) : null);
			const title = textFromField(rec.name) ?? asString(rec.title);
			const dealPrice = normalizePriceRupees(
				textFromField(rec.normal_price) ?? rec.price,
			);

			if (pid && title && dealPrice) {
				if (!seenIds.has(pid)) {
					seenIds.add(pid);
					const mrp = normalizePriceRupees(textFromField(rec.mrp) ?? rec.mrp);
					const isSoldOut = rec.is_sold_out === true;
					const inventory =
						typeof rec.inventory === "number" ? rec.inventory : undefined;
					const inStock = !isSoldOut && (inventory === undefined || inventory > 0);
					const brand =
						textFromField(rec.brand_name) ??
						asString(rec.brand) ??
						(isRecord(rec.brand) ? asString(rec.brand.name) : null);
					const imageObj = isRecord(rec.image) ? rec.image : null;
					const imageUrl = resolveHttpsImageUrl(
						imageObj?.url ?? rec.image_url,
					);
					const variantText =
						textFromField(rec.variant) ?? asString(rec.unit) ?? title;
					const attributes = parseQuickCommercePackAttributes(variantText);

					const item: ProductIngestItem = {
						productId: pid,
						title,
						dealPrice,
						...(mrp && dealPrice <= mrp * 1.05 ? { mrp } : {}),
						currency: "INR",
						inStock,
						source: "search",
						...(imageUrl ? { imageUrl } : {}),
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
			const parsedUrl = new URL(urlString, "https://blinkit.com");
			const pdpId = extractBlinkitProductId(parsedUrl);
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
