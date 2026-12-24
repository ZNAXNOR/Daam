import type {
	ExclusionsConfig,
	MarketplaceVertical,
	ProductIngestItem,
	ProductPayload,
	StorePlatform,
} from "@daam/contracts";
import type { BridgePayloadEvent } from "../bridge/isolatedBridge";

export type PageType = "pdp" | "listing" | "excluded";

export type PdpInspectionResult =
	| { status: "ready"; payload: ProductPayload }
	| { status: "unavailable"; productId: string | null; reason: string; errorCode: string };

export interface BridgeParseResult {
	pdp?: ProductPayload | null;
	items?: ProductIngestItem[];
}

export interface CarouselSelectors {
	containers: string[];
	card: string[];
	price: string[];
}

export interface PlatformAdapter {
	readonly platform: StorePlatform;
	readonly vertical: MarketplaceVertical;
	matchesUrl(url: URL): boolean;
	isExcluded(url: URL, exclusions: ExclusionsConfig): boolean;
	classifyPage(url: URL, doc: Document): PageType;
	normalizeRoutePattern(url: URL): string;
	getProtectedContainerSelector(): string | null;
	getPriceSelectors(pageType: "pdp" | "listing"): string[];
	getSearchCardSelectors(): string[];
	getCompiledCardSelector(): string;
	getCarouselSelectors(): CarouselSelectors | null;
	extractProductIdFromUrl(url: URL): string | null;
	extractCardProductId(el: Element): string | null;
	extractPdp(doc: Document): Promise<ProductPayload | null> | ProductPayload | null;
	inspectPdp?(doc: Document): Promise<PdpInspectionResult> | PdpInspectionResult;
	extractSearchCard(el: Element): ProductIngestItem | null;
	extractCarouselCard(el: Element): ProductIngestItem | null;
	findAnchorFallbackCards(root: ParentNode, capturedIds: Set<string>): Element[];
	extractAnchorFallbackCard(el: Element): ProductIngestItem | null;
	getSnapshotScopeSelectors(pageType: "pdp" | "listing"): string[];
	getPiiExcludeSelectors(): string[];
	getLocationKey?(doc: Document): string | null;
	getPdpChipAnchorSelectors?(): string[];
	getPdpWatchRootSelectors?(): string[];
	getPrivacyExcludePathPatterns?(): RegExp[];
	parseNetworkPayload?(event: BridgePayloadEvent): BridgeParseResult | null;
	parseHydrationPayload?(
		globalKey: string,
		payload: unknown,
		url: URL,
	): BridgeParseResult | null;
}
