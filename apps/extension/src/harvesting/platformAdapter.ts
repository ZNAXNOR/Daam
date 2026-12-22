import type { ExclusionsConfig, ProductIngestItem, ProductPayload, StorePlatform } from "@daam/contracts";

export type PageType = "pdp" | "listing" | "excluded";

export interface CarouselSelectors {
	containers: string[];
	card: string[];
	price: string[];
}

export interface PlatformAdapter {
	readonly platform: StorePlatform;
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
	extractSearchCard(el: Element): ProductIngestItem | null;
	extractCarouselCard(el: Element): ProductIngestItem | null;
	findAnchorFallbackCards(root: ParentNode, capturedIds: Set<string>): Element[];
	extractAnchorFallbackCard(el: Element): ProductIngestItem | null;
	getSnapshotScopeSelectors(pageType: "pdp" | "listing"): string[];
	getPiiExcludeSelectors(): string[];
	getLocationKey?(doc: Document): string | null;
}
