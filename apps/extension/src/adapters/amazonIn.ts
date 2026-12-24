import {
	normalizeRoutePattern,
	type ExclusionsConfig,
	type ProductIngestItem,
	type ProductPayload,
} from "@daam/contracts";
import { BUNDLED_EXCLUSIONS, isExcludedUrl } from "../config/exclusionLoader";
import {
	getInMemorySiteConfig,
	resolveSubStoreContext,
} from "../config/siteRegistryLoader";
import bundledSelectors from "../config/selectors.json";
import { isAmazonDiscoveryPage, isAmazonListingPage } from "../diagnostics";
import { extractAmazonData, inspectAmazonPage } from "../extractors/amazon";
import {
	extractAnchorFallbackCard,
	extractCarouselCard,
	extractSearchCard,
	findAnchorFallbackCards,
} from "../extractors/amazonCards";
import type {
	CarouselSelectors,
	PageType,
	PdpInspectionResult,
	PlatformAdapter,
} from "../harvesting/platformAdapter";
import { DEFAULT_PII_BLOCKLIST_SELECTORS } from "../utils/domPruner";

export type AmazonInSelectors = typeof bundledSelectors.amazon_in;

const PDP_PROTECTED_CARD_SELECTOR =
	"#leftCol, #centerCol, #rightCol, #twister, #tp-inline-twister-dim-values-container, #buybox";

const LISTING_SNAPSHOT_SCOPE_SELECTORS = [
	".s-main-slot",
	'[data-testid="grid-deals-container"]',
	"#gridItemRoot",
];

const PDP_SNAPSHOT_SCOPE_SELECTORS = ["#dp-container", "#centerCol", "#rightCol"];
const PDP_CHIP_ANCHOR_SELECTORS = [
	"#corePriceDisplay_desktop_feature_div",
	"#corePrice_feature_div",
	"#apex_desktop",
	"#title",
];
const PDP_WATCH_ROOT_SELECTORS = ["#dp-container", "input#ASIN"];

function extractAmazonBreadcrumbs(doc: Document): string[] {
	const links = doc.querySelectorAll(
		"#wayfinding-breadcrumbs_feature_div a, .a-breadcrumb a",
	);
	const crumbs: string[] = [];
	for (const link of links) {
		const text = link.textContent?.trim();
		if (text) {
			crumbs.push(text);
		}
	}
	return crumbs;
}

export class AmazonInAdapter implements PlatformAdapter {
	readonly platform = "amazon_in" as const;
	readonly vertical = "ecommerce" as const;
	private readonly compiledCardSelector: string;

	constructor(private readonly selectors: AmazonInSelectors = bundledSelectors.amazon_in) {
		this.compiledCardSelector = this.selectors.search.card.join(", ");
	}

	matchesUrl(url: URL): boolean {
		return url.hostname === "amazon.in" || url.hostname.endsWith(".amazon.in");
	}

	isExcluded(url: URL, exclusions: ExclusionsConfig): boolean {
		return isExcludedUrl(url.toString(), exclusions);
	}

	classifyPage(url: URL, doc: Document): PageType {
		if (!this.matchesUrl(url) || isExcludedUrl(url.toString(), BUNDLED_EXCLUSIONS)) {
			return "excluded";
		}

		const linkedAsin = /^\/l(?:\/|$)/i.test(url.pathname)
			? (url.searchParams.get("asin") ?? url.searchParams.get("pd_rd_i"))
			: null;
		const isLinkedPdp = Boolean(linkedAsin && /^[A-Z0-9]{10}$/i.test(linkedAsin));
		const isPdpUrl = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i.test(url.pathname);
		const hasPdpDomSignal = Boolean(doc.querySelector("#dp-container, input#ASIN"));
		const isPdpPage =
			isPdpUrl ||
			isLinkedPdp ||
			(hasPdpDomSignal &&
				(!isAmazonListingPage(url) || /^\/l(?:\/|$)/i.test(url.pathname)));

		if (isPdpPage) {
			return "pdp";
		}
		if (isAmazonDiscoveryPage(url)) {
			return "listing";
		}
		return "excluded";
	}

	normalizeRoutePattern(url: URL): string {
		return normalizeRoutePattern(this.platform, url.pathname);
	}

	getProtectedContainerSelector(): string | null {
		return PDP_PROTECTED_CARD_SELECTOR;
	}

	getPriceSelectors(pageType: "pdp" | "listing"): string[] {
		return pageType === "listing"
			? this.selectors.search.price
			: this.selectors.carousel.price;
	}

	getSearchCardSelectors(): string[] {
		return this.selectors.search.card;
	}

	getCompiledCardSelector(): string {
		return this.compiledCardSelector;
	}

	getCarouselSelectors(): CarouselSelectors | null {
		return this.selectors.carousel;
	}

	extractProductIdFromUrl(url: URL): string | null {
		const pathMatch = url.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i)?.[1];
		const linkedMatch = /^\/l(?:\/|$)/i.test(url.pathname)
			? (url.searchParams.get("asin") ?? url.searchParams.get("pd_rd_i"))
			: null;
		const candidate = pathMatch ?? linkedMatch;
		return candidate && /^[A-Z0-9]{10}$/i.test(candidate) ? candidate.toUpperCase() : null;
	}

	extractCardProductId(el: Element): string | null {
		const ownAsin = el.getAttribute("data-asin")?.trim().toUpperCase();
		if (ownAsin && /^[A-Z0-9]{10}$/.test(ownAsin)) {
			return ownAsin;
		}
		const nestedAsin = el
			.querySelector("[data-asin]")
			?.getAttribute("data-asin")
			?.trim()
			.toUpperCase();
		if (nestedAsin && /^[A-Z0-9]{10}$/.test(nestedAsin)) {
			return nestedAsin;
		}
		const linkHref = el
			.querySelector<HTMLAnchorElement>('a[href*="/dp/"], a[href*="/gp/product/"]')
			?.getAttribute("href");
		if (linkHref) {
			const match = linkHref.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?]|$)/i)?.[1];
			if (match) {
				return match.toUpperCase();
			}
		}
		return null;
	}

	async extractPdp(doc: Document): Promise<ProductPayload | null> {
		const payload = await extractAmazonData(this.selectors, doc);
		if (!payload) {
			return null;
		}
		const amazonConfig = getInMemorySiteConfig("amazon_in");
		if (!amazonConfig) {
			return payload;
		}
		const url = new URL(doc.location?.href ?? window.location.href);
		const ctx = resolveSubStoreContext(
			amazonConfig,
			url,
			extractAmazonBreadcrumbs(doc),
		);
		return {
			...payload,
			platform: ctx.platform,
			...(ctx.subStore
				? { attributes: { ...payload.attributes, subStore: ctx.subStore } }
				: {}),
		};
	}

	async inspectPdp(doc: Document): Promise<PdpInspectionResult> {
		const result = await inspectAmazonPage(this.selectors, doc);
		if (result.status !== "ready") {
			return result;
		}
		const amazonConfig = getInMemorySiteConfig("amazon_in");
		if (!amazonConfig) {
			return result;
		}
		const url = new URL(doc.location?.href ?? window.location.href);
		const ctx = resolveSubStoreContext(
			amazonConfig,
			url,
			extractAmazonBreadcrumbs(doc),
		);
		return {
			status: "ready",
			payload: {
				...result.payload,
				platform: ctx.platform,
				...(ctx.subStore
					? {
							attributes: {
								...result.payload.attributes,
								subStore: ctx.subStore,
							},
						}
					: {}),
			},
		};
	}

	private applyListingSubStore(item: ProductIngestItem | null): ProductIngestItem | null {
		if (!item || typeof location === "undefined") {
			return item;
		}
		const amazonConfig = getInMemorySiteConfig("amazon_in");
		if (!amazonConfig) {
			return item;
		}
		try {
			const ctx = resolveSubStoreContext(amazonConfig, new URL(location.href));
			if (!ctx.subStore) {
				return item;
			}
			return {
				...item,
				attributes: { ...item.attributes, subStore: ctx.subStore },
			};
		} catch {
			return item;
		}
	}

	extractSearchCard(el: Element): ProductIngestItem | null {
		return this.applyListingSubStore(extractSearchCard(el, this.selectors.search));
	}

	extractCarouselCard(el: Element): ProductIngestItem | null {
		return this.applyListingSubStore(extractCarouselCard(el, this.selectors.carousel));
	}

	findAnchorFallbackCards(root: ParentNode, capturedIds: Set<string>): Element[] {
		return findAnchorFallbackCards(root, capturedIds);
	}

	extractAnchorFallbackCard(el: Element): ProductIngestItem | null {
		return this.applyListingSubStore(extractAnchorFallbackCard(el));
	}

	getSnapshotScopeSelectors(pageType: "pdp" | "listing"): string[] {
		return pageType === "listing"
			? [...LISTING_SNAPSHOT_SCOPE_SELECTORS]
			: [...PDP_SNAPSHOT_SCOPE_SELECTORS];
	}

	getPiiExcludeSelectors(): string[] {
		return [...DEFAULT_PII_BLOCKLIST_SELECTORS];
	}

	getPdpChipAnchorSelectors(): string[] {
		return [...PDP_CHIP_ANCHOR_SELECTORS];
	}

	getPdpWatchRootSelectors(): string[] {
		return [...PDP_WATCH_ROOT_SELECTORS];
	}
}
