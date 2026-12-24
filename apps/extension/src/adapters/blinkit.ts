import {
	normalizeRoutePattern,
	type ExclusionsConfig,
	type ProductIngestItem,
	type ProductPayload,
} from "@daam/contracts";
import type { CarouselSelectors, PageType, PlatformAdapter } from "../harvesting/platformAdapter";
import { DEFAULT_PII_BLOCKLIST_SELECTORS } from "../utils/domPruner";

/**
 * Disabled stub adapter for Blinkit (hyperlocal quick-commerce).
 * Pending selector/state extractors, coarse locationKey bucket logic, and fixture coverage.
 */
export class BlinkitStubAdapter implements PlatformAdapter {
	readonly platform = "blinkit" as const;
	readonly vertical = "quick_commerce" as const;

	matchesUrl(_url: URL): boolean {
		return false;
	}

	isExcluded(_url: URL, _exclusions: ExclusionsConfig): boolean {
		return true;
	}

	classifyPage(_url: URL, _doc: Document): PageType {
		return "excluded";
	}

	normalizeRoutePattern(url: URL): string {
		return normalizeRoutePattern(this.platform, url.pathname);
	}

	getProtectedContainerSelector(): string | null {
		return null;
	}

	getPriceSelectors(_pageType: "pdp" | "listing"): string[] {
		return [];
	}

	getSearchCardSelectors(): string[] {
		return [];
	}

	getCompiledCardSelector(): string {
		return "";
	}

	getCarouselSelectors(): CarouselSelectors | null {
		return null;
	}

	extractProductIdFromUrl(_url: URL): string | null {
		return null;
	}

	extractCardProductId(_el: Element): string | null {
		return null;
	}

	extractPdp(_doc: Document): ProductPayload | null {
		return null;
	}

	extractSearchCard(_el: Element): ProductIngestItem | null {
		return null;
	}

	extractCarouselCard(_el: Element): ProductIngestItem | null {
		return null;
	}

	findAnchorFallbackCards(_root: ParentNode, _capturedIds: Set<string>): Element[] {
		return [];
	}

	extractAnchorFallbackCard(_el: Element): ProductIngestItem | null {
		return null;
	}

	getSnapshotScopeSelectors(_pageType: "pdp" | "listing"): string[] {
		return [];
	}

	getPiiExcludeSelectors(): string[] {
		return [...DEFAULT_PII_BLOCKLIST_SELECTORS];
	}

	getLocationKey(_doc: Document): string | null {
		return null;
	}
}
