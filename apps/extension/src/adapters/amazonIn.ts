import {
	normalizeRoutePattern,
	type ExclusionsConfig,
	type ProductIngestItem,
	type ProductPayload,
} from "@daam/contracts";
import { BUNDLED_EXCLUSIONS, isExcludedUrl } from "../config/exclusionLoader";
import bundledSelectors from "../config/selectors.json";
import { isAmazonDiscoveryPage, isAmazonListingPage } from "../diagnostics";
import { extractAmazonData } from "../extractors/amazon";
import {
	extractAnchorFallbackCard,
	extractCarouselCard,
	extractSearchCard,
	findAnchorFallbackCards,
} from "../extractors/amazonCards";
import type { CarouselSelectors, PageType, PlatformAdapter } from "../harvesting/platformAdapter";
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

export class AmazonInAdapter implements PlatformAdapter {
	readonly platform = "amazon_in" as const;

	constructor(private readonly selectors: AmazonInSelectors = bundledSelectors.amazon_in) {}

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

	getCarouselSelectors(): CarouselSelectors | null {
		return this.selectors.carousel;
	}

	extractPdp(doc: Document): Promise<ProductPayload | null> {
		return extractAmazonData(this.selectors, doc);
	}

	extractSearchCard(el: Element): ProductIngestItem | null {
		return extractSearchCard(el, this.selectors.search);
	}

	extractCarouselCard(el: Element): ProductIngestItem | null {
		return extractCarouselCard(el, this.selectors.carousel);
	}

	findAnchorFallbackCards(root: ParentNode, capturedIds: Set<string>): Element[] {
		return findAnchorFallbackCards(root, capturedIds);
	}

	extractAnchorFallbackCard(el: Element): ProductIngestItem | null {
		return extractAnchorFallbackCard(el);
	}

	getSnapshotScopeSelectors(pageType: "pdp" | "listing"): string[] {
		return pageType === "listing"
			? [...LISTING_SNAPSHOT_SCOPE_SELECTORS]
			: [...PDP_SNAPSHOT_SCOPE_SELECTORS];
	}

	getPiiExcludeSelectors(): string[] {
		return [...DEFAULT_PII_BLOCKLIST_SELECTORS];
	}
}
