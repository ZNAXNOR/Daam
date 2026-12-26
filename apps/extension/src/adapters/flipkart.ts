import { BUNDLED_SITE_CONFIGS } from "@daam/site-configs";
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
	extractFlipkartCardFallback,
	extractFlipkartCardId,
	extractFlipkartPdp,
	extractFlipkartProductId,
	findFlipkartCardElements,
	findFlipkartCardPriceElement,
	getFlipkartLocationKey,
	isFlipkartHost,
	isFlipkartListingUrl,
	isFlipkartMinutesUrl,
	isFlipkartPdpUrl,
	parseFlipkartPageData,
	type FlipkartPlatform,
} from "../extractors/flipkartData";
import type {
	BridgeParseResult,
	CarouselSelectors,
	PageType,
	PlatformAdapter,
} from "../harvesting/platformAdapter";
import { DEFAULT_PII_BLOCKLIST_SELECTORS } from "../utils/domPruner";

const FLIPKART_SITE_CONFIG = BUNDLED_SITE_CONFIGS.flipkart;
const MAX_ADAPTER_CACHE_ITEMS = 200;

const FLIPKART_PRIVACY_PATTERNS: RegExp[] = [
	/^\/(viewcart|checkout|account|orders|plus|travel|flights|login|supercoin)(\/|$)/i,
];

function setBounded<K, V>(map: Map<K, V>, key: K, value: V, max = MAX_ADAPTER_CACHE_ITEMS): void {
	if (!map.has(key) && map.size >= max) {
		const oldest = map.keys().next().value;
		if (oldest !== undefined) {
			map.delete(oldest);
		}
	}
	map.set(key, value);
}

abstract class BaseFlipkartAdapter implements PlatformAdapter {
	abstract readonly platform: FlipkartPlatform;
	abstract readonly vertical: "ecommerce" | "quick_commerce";

	private readonly cachedItems = new Map<string, ProductIngestItem>();
	private readonly cachedPdps = new Map<string, ProductPayload>();

	abstract matchesUrl(url: URL): boolean;

	isExcluded(url: URL, exclusions: ExclusionsConfig): boolean {
		if (!isFlipkartHost(url.hostname)) {
			return true;
		}
		if (isPrivatePath(url.href)) {
			return true;
		}
		const pathname = url.pathname;
		if (FLIPKART_PRIVACY_PATTERNS.some((pattern) => pattern.test(pathname))) {
			return true;
		}
		return isExcludedUrl(url.href, exclusions);
	}

	classifyPage(url: URL, _doc: Document): PageType {
		if (!this.matchesUrl(url)) {
			return "excluded";
		}
		if (isFlipkartPdpUrl(url)) {
			return "pdp";
		}
		if (isFlipkartListingUrl(url)) {
			return "listing";
		}
		return "excluded";
	}

	normalizeRoutePattern(url: URL): string {
		return normalizeRoutePattern(this.platform, url.pathname);
	}

	getProtectedContainerSelector(): string | null {
		return '[data-daam-pdp-price="1"]';
	}

	getPriceSelectors(pageType: "pdp" | "listing"): string[] {
		if (pageType === "listing") {
			return [
				...(FLIPKART_SITE_CONFIG?.priceSelectors ?? [
					'[data-daam-price="1"]',
					'a[href*="/p/itm"]',
				]),
			];
		}
		return ['[data-daam-pdp-price="1"]', "h1"];
	}

	getSearchCardSelectors(): string[] {
		return [
			...(FLIPKART_SITE_CONFIG?.listingCardSelectors ?? [
				"[data-id]",
				'a[href*="/p/itm"]',
			]),
		];
	}

	getCompiledCardSelector(): string {
		return this.getSearchCardSelectors().join(", ");
	}

	getCarouselSelectors(): CarouselSelectors | null {
		return {
			containers: ["div[data-item-key]", "#container"],
			card: this.getSearchCardSelectors(),
			price: this.getPriceSelectors("listing"),
		};
	}

	extractProductIdFromUrl(url: URL): string | null {
		return extractFlipkartProductId(url);
	}

	extractCardProductId(el: Element): string | null {
		return extractFlipkartCardId(el);
	}

	extractPdp(doc: Document): ProductPayload | null {
		const url = new URL(doc.location?.href ?? window.location.href);
		const pid = extractFlipkartProductId(url);
		const cachedPdp = pid ? this.cachedPdps.get(pid) ?? null : null;
		return extractFlipkartPdp(doc, url, this.platform, cachedPdp);
	}

	extractSearchCard(el: Element): ProductIngestItem | null {
		let targetEl = el;
		if (
			targetEl.matches('a[href*="/p/"]') &&
			!findFlipkartCardPriceElement(targetEl) &&
			targetEl.parentElement &&
			targetEl.parentElement.querySelectorAll('a[href*="/p/"]').length === 1
		) {
			targetEl = targetEl.parentElement;
		}
		const pid = extractFlipkartCardId(targetEl);
		if (!pid) {
			return null;
		}
		const priceEl = findFlipkartCardPriceElement(targetEl);
		if (priceEl && !priceEl.hasAttribute("data-daam-price")) {
			priceEl.setAttribute("data-daam-price", "1");
		}
		return this.cachedItems.get(pid) ?? extractFlipkartCardFallback(targetEl);
	}

	extractCarouselCard(el: Element): ProductIngestItem | null {
		if (
			el.hasAttribute("data-daam-pdp-price") ||
			el.querySelector('[data-daam-pdp-price="1"]') ||
			el.closest('[data-daam-pdp-price="1"]')
		) {
			return null;
		}
		const item = this.extractSearchCard(el);
		if (!item) {
			return null;
		}
		return {
			...item,
			source: "carousel",
			sourceConfidence: "listing_card",
		};
	}

	findAnchorFallbackCards(root: ParentNode, capturedIds: Set<string>): Element[] {
		return findFlipkartCardElements(root, capturedIds);
	}

	extractAnchorFallbackCard(el: Element): ProductIngestItem | null {
		return this.extractSearchCard(el);
	}

	getSnapshotScopeSelectors(pageType: "pdp" | "listing"): string[] {
		return pageType === "pdp" ? ["#container", "main"] : ["[data-id]", "#container"];
	}

	getPiiExcludeSelectors(): string[] {
		return [...DEFAULT_PII_BLOCKLIST_SELECTORS];
	}

	getPdpChipAnchorSelectors(): string[] {
		return [
			...(FLIPKART_SITE_CONFIG?.pdpChipAnchors ?? [
				'[data-daam-pdp-price="1"]',
				"h1",
				"#container",
				"main",
			]),
		];
	}

	getPdpWatchRootSelectors(): string[] {
		return ["h1", "#container"];
	}

	getPrivacyExcludePathPatterns(): RegExp[] {
		return [...FLIPKART_PRIVACY_PATTERNS];
	}

	parseNetworkPayload(event: BridgePayloadEvent): BridgeParseResult | null {
		let parsedUrl: URL;
		try {
			parsedUrl = new URL(event.url, "https://www.flipkart.com");
		} catch {
			return null;
		}
		return this.ingestParsedPage(event.payload, parsedUrl);
	}

	parseHydrationPayload(
		_globalKey: string,
		payload: unknown,
		url: URL,
	): BridgeParseResult | null {
		return this.ingestParsedPage(payload, url);
	}

	private ingestParsedPage(payload: unknown, url: URL): BridgeParseResult | null {
		const parsed = parseFlipkartPageData(payload, {
			platform: this.platform,
			url,
		});
		if (!parsed) {
			return null;
		}
		if (parsed.pdp) {
			setBounded(this.cachedPdps, parsed.pdp.productId, parsed.pdp);
		}
		for (const item of parsed.items) {
			setBounded(this.cachedItems, item.productId, item);
		}
		return {
			...(parsed.pdp ? { pdp: parsed.pdp } : {}),
			...(parsed.items.length > 0 ? { items: parsed.items } : {}),
		};
	}
}

export class FlipkartAdapter extends BaseFlipkartAdapter {
	readonly platform = "flipkart" as const;
	readonly vertical = "ecommerce" as const;

	matchesUrl(url: URL): boolean {
		return isFlipkartHost(url.hostname) && !isFlipkartMinutesUrl(url);
	}
}

export class FlipkartMinutesAdapter extends BaseFlipkartAdapter {
	readonly platform = "flipkart_minutes" as const;
	readonly vertical = "quick_commerce" as const;

	matchesUrl(url: URL): boolean {
		return isFlipkartMinutesUrl(url);
	}

	getLocationKey(doc: Document): string | null {
		return getFlipkartLocationKey(doc);
	}
}
