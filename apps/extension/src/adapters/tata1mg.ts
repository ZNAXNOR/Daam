import {
	normalizeRoutePattern,
	type ExclusionsConfig,
	type ProductAttributes,
	type ProductIngestItem,
	type ProductPayload,
} from "@daam/contracts";
import type { BridgePayloadEvent } from "../bridge/isolatedBridge";
import { isPrivatePath } from "../bridge/privacyGuard";
import { isExcludedUrl } from "../config/exclusionLoader";
import {
	extractNumericOrSlugIdFromUrl,
	extractPharmaLabCardFallback,
	extractPharmaLabPdpFallback,
	parseLabTestAttributes,
	parsePharmaAttributes,
} from "../extractors/pharmaLabData";
import {
	markCardPriceElement,
	normalizePriceRupees,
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
const LOCATION_SELECTORS = ['[data-testid*="location"]', "header button", "header span"];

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

export function isTata1mgHost(hostname: string): boolean {
	const lower = hostname.toLowerCase();
	return lower === "1mg.com" || lower.endsWith(".1mg.com");
}

export function isTata1mgLabUrl(url: URL): boolean {
	if (!isTata1mgHost(url.hostname)) {
		return false;
	}
	return /^\/(labs|diagnostics|packages|tests)(\/|$)/i.test(url.pathname);
}

export function extractTata1mgProductId(url: URL): string | null {
	return extractNumericOrSlugIdFromUrl(url, /-(\d{4,12})(?:\/|$)/);
}

function extractTata1mgIdFromHref(href: string): string | null {
	if (!href) {
		return null;
	}
	try {
		return extractTata1mgProductId(new URL(href, "https://www.1mg.com"));
	} catch {
		return null;
	}
}

function resolveTata1mgSubStore(url: URL): string | undefined {
	if (isTata1mgLabUrl(url)) {
		return "labs";
	}
	if (/^\/drugs(\/|$)/i.test(url.pathname)) {
		return "rx";
	}
	if (/^\/otc(\/|$)/i.test(url.pathname)) {
		return "otc";
	}
	return undefined;
}

abstract class BaseTata1mgAdapter implements PlatformAdapter {
	abstract readonly platform: "tata_1mg" | "tata_1mg_labs";
	abstract readonly vertical: "pharma" | "lab_test";

	private readonly cachedItems = new Map<string, ProductIngestItem>();
	private readonly cachedPdps = new Map<string, ProductPayload>();

	abstract matchesUrl(url: URL): boolean;

	isExcluded(url: URL, exclusions: ExclusionsConfig): boolean {
		if (!isTata1mgHost(url.hostname)) {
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
		if (
			/^\/(drugs|otc|labs\/[^/]+\/[^/]+|packages)\/.+/i.test(url.pathname) &&
			/-\d{4,12}$/.test(url.pathname)
		) {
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
			? ['[data-daam-price="1"]', 'a[href*="/drugs/"], a[href*="/otc/"], a[href*="/labs/"]']
			: ["h1"];
	}

	getSearchCardSelectors(): string[] {
		return ['a[href*="/drugs/"], a[href*="/otc/"], a[href*="/labs/"]'];
	}

	getCompiledCardSelector(): string {
		return 'a[href*="/drugs/"], a[href*="/otc/"], a[href*="/labs/"]';
	}

	getCarouselSelectors(): CarouselSelectors | null {
		return null;
	}

	extractProductIdFromUrl(url: URL): string | null {
		return extractTata1mgProductId(url);
	}

	extractCardProductId(el: Element): string | null {
		const link = el.matches("a[href]")
			? (el as HTMLAnchorElement)
			: el.querySelector<HTMLAnchorElement>(
					'a[href*="/drugs/"], a[href*="/otc/"], a[href*="/labs/"]',
				);
		return extractTata1mgIdFromHref(link?.getAttribute("href") ?? "");
	}

	extractPdp(doc: Document): ProductPayload | null {
		const url = new URL(doc.location?.href ?? window.location.href);
		const pid = extractTata1mgProductId(url);
		const cached = pid ? this.cachedPdps.get(pid) ?? null : null;
		return extractPharmaLabPdpFallback(doc, this.platform, pid, {
			cachedPdp: cached,
			isLab: this.vertical === "lab_test",
			labPartner: this.vertical === "lab_test" ? "Tata 1mg Labs" : undefined,
			subStore: resolveTata1mgSubStore(url),
			locationSelectors: LOCATION_SELECTORS,
		});
	}

	extractSearchCard(el: Element): ProductIngestItem | null {
		const pid = this.extractCardProductId(el);
		if (!pid) {
			return null;
		}
		markCardPriceElement(el);
		const url = new URL(
			typeof location !== "undefined" ? location.href : "https://www.1mg.com/",
		);
		return (
			this.cachedItems.get(pid) ??
			extractPharmaLabCardFallback(
				el,
				'a[href*="/drugs/"], a[href*="/otc/"], a[href*="/labs/"]',
				extractTata1mgIdFromHref,
				{
					isLab: this.vertical === "lab_test",
					labPartner: this.vertical === "lab_test" ? "Tata 1mg Labs" : undefined,
					subStore: resolveTata1mgSubStore(url),
				},
			)
		);
	}

	extractCarouselCard(_el: Element): ProductIngestItem | null {
		return null;
	}

	findAnchorFallbackCards(root: ParentNode, capturedIds: Set<string>): Element[] {
		const matched: Element[] = [];
		for (const link of root.querySelectorAll<HTMLAnchorElement>(
			'a[href*="/drugs/"], a[href*="/otc/"], a[href*="/labs/"]',
		)) {
			const pid = extractTata1mgIdFromHref(link.getAttribute("href") ?? "");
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
		return pageType === "pdp" ? ["main", "h1"] : ["main"];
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
		const parsedUrl = new URL(urlString, "https://www.1mg.com");
		const subStore = resolveTata1mgSubStore(parsedUrl);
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
			const pid =
				typeof rec.id === "number"
					? String(rec.id)
					: asString(rec.id) ?? asString(rec.sku_id);
			const title = asString(rec.name) ?? asString(rec.sku_name) ?? asString(rec.title);
			const dealPrice = normalizePriceRupees(
				rec.discounted_price ?? rec.offer_price ?? rec.price ?? rec.selling_price,
			);

			if (pid && title && dealPrice) {
				if (!seenIds.has(pid)) {
					seenIds.add(pid);
					const mrp = normalizePriceRupees(rec.mrp ?? rec.actual_price);
					const inStock =
						rec.available !== false &&
						rec.in_stock !== false &&
						rec.is_sold_out !== true;
					const imageUrl = resolveHttpsImageUrl(
						rec.image ?? rec.image_url ?? rec.cropped_image,
					);
					const saltText = asString(rec.short_composition) ?? asString(rec.salt_composition);
					const packText = asString(rec.pack_size_label) ?? title;

					let attributes: ProductAttributes | undefined;
					if (this.vertical === "lab_test") {
						const count =
							typeof rec.tests_count === "number"
								? rec.tests_count
								: typeof rec.parameter_count === "number"
									? rec.parameter_count
									: undefined;
						const labText = [
							title,
							count ? `Includes ${count} tests` : "",
							asString(rec.report_time) ?? "",
						].join(" ");
						attributes = parseLabTestAttributes(labText, "Tata 1mg Labs", "labs");
					} else {
						attributes = parsePharmaAttributes(packText, saltText, subStore);
					}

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
		const pdpId = extractTata1mgProductId(parsedUrl);
		const match = pdpId ? items.find((item) => item.productId === pdpId) : items[0];
		if (pdpId && match && match.dealPrice && match.dealPrice > 0) {
			pdp = {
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
			this.cachedPdps.set(pdp.productId, pdp);
		}

		return pdp || items.length > 0 ? { ...(pdp ? { pdp } : {}), items } : null;
	}
}

export class Tata1mgAdapter extends BaseTata1mgAdapter {
	readonly platform = "tata_1mg" as const;
	readonly vertical = "pharma" as const;

	matchesUrl(url: URL): boolean {
		return isTata1mgHost(url.hostname) && !isTata1mgLabUrl(url);
	}
}

export class Tata1mgLabsAdapter extends BaseTata1mgAdapter {
	readonly platform = "tata_1mg_labs" as const;
	readonly vertical = "lab_test" as const;

	matchesUrl(url: URL): boolean {
		return isTata1mgLabUrl(url);
	}
}
