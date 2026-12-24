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
	extractNumericOrSlugIdFromUrl,
	extractPharmaLabCardFallback,
	extractPharmaLabPdpFallback,
	parseLabTestAttributes,
} from "../extractors/pharmaLabData";
import {
	extractSafeLocationKey,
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
const LOCATION_SELECTORS = ['[data-testid*="city"]', '[data-testid*="location"]', "header button"];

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

export function isOrangeHealthHost(hostname: string): boolean {
	const lower = hostname.toLowerCase();
	return lower === "orangehealth.in" || lower.endsWith(".orangehealth.in");
}

export function extractOrangeHealthProductId(url: URL): string | null {
	return extractNumericOrSlugIdFromUrl(url, /-(\d{3,10})(?:\/|$)/);
}

function extractOrangeHealthIdFromHref(href: string): string | null {
	if (!href) {
		return null;
	}
	try {
		return extractOrangeHealthProductId(new URL(href, "https://www.orangehealth.in"));
	} catch {
		return null;
	}
}

export class OrangeHealthAdapter implements PlatformAdapter {
	readonly platform = "orange_health" as const;
	readonly vertical = "lab_test" as const;

	private readonly cachedItems = new Map<string, ProductIngestItem>();
	private readonly cachedPdps = new Map<string, ProductPayload>();

	matchesUrl(url: URL): boolean {
		return isOrangeHealthHost(url.hostname);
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
		if (/^\/(tests|packages|lab-tests)\/[^/]+/i.test(url.pathname)) {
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
			? ['[data-daam-price="1"]', 'a[href*="/tests/"], a[href*="/packages/"]']
			: ["h1"];
	}

	getSearchCardSelectors(): string[] {
		return ['a[href*="/tests/"], a[href*="/packages/"]'];
	}

	getCompiledCardSelector(): string {
		return 'a[href*="/tests/"], a[href*="/packages/"]';
	}

	getCarouselSelectors(): CarouselSelectors | null {
		return null;
	}

	extractProductIdFromUrl(url: URL): string | null {
		return extractOrangeHealthProductId(url);
	}

	extractCardProductId(el: Element): string | null {
		const link = el.matches("a[href]")
			? (el as HTMLAnchorElement)
			: el.querySelector<HTMLAnchorElement>('a[href*="/tests/"], a[href*="/packages/"]');
		return extractOrangeHealthIdFromHref(link?.getAttribute("href") ?? "");
	}

	extractPdp(doc: Document): ProductPayload | null {
		const url = new URL(doc.location?.href ?? window.location.href);
		const pid = extractOrangeHealthProductId(url);
		const cached = pid ? this.cachedPdps.get(pid) ?? null : null;
		return extractPharmaLabPdpFallback(doc, this.platform, pid, {
			cachedPdp: cached,
			isLab: true,
			labPartner: "Orange Health Labs",
			subStore: "labs",
			locationSelectors: LOCATION_SELECTORS,
		});
	}

	extractSearchCard(el: Element): ProductIngestItem | null {
		const pid = this.extractCardProductId(el);
		if (!pid) {
			return null;
		}
		markCardPriceElement(el);
		return (
			this.cachedItems.get(pid) ??
			extractPharmaLabCardFallback(
				el,
				'a[href*="/tests/"], a[href*="/packages/"]',
				extractOrangeHealthIdFromHref,
				{
					isLab: true,
					labPartner: "Orange Health Labs",
					subStore: "labs",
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
			'a[href*="/tests/"], a[href*="/packages/"]',
		)) {
			const pid = extractOrangeHealthIdFromHref(link.getAttribute("href") ?? "");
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
			const pid =
				typeof rec.id === "number"
					? String(rec.id)
					: asString(rec.id) ?? asString(rec.slug);
			const title = asString(rec.name) ?? asString(rec.title);
			const dealPrice = normalizePriceRupees(
				rec.offer_price ?? rec.discounted_price ?? rec.price,
			);

			if (pid && title && dealPrice) {
				if (!seenIds.has(pid)) {
					seenIds.add(pid);
					const mrp = normalizePriceRupees(rec.mrp ?? rec.actual_price);
					const imageUrl = resolveHttpsImageUrl(rec.image_url ?? rec.image);
					const count =
						typeof rec.parameter_count === "number"
							? rec.parameter_count
							: typeof rec.tests_count === "number"
								? rec.tests_count
								: undefined;
					const tat = asString(rec.tat) ?? asString(rec.report_time) ?? "";
					const labText = [
						title,
						count ? `Includes ${count} tests` : "",
						tat,
					].join(" ");
					const attributes = parseLabTestAttributes(
						labText,
						"Orange Health Labs",
						"labs",
					);

					const item: ProductIngestItem = {
						productId: pid,
						title,
						dealPrice,
						...(mrp && dealPrice <= mrp * 1.05 ? { mrp } : {}),
						currency: "INR",
						inStock: rec.is_available !== false,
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
			const parsedUrl = new URL(urlString, "https://www.orangehealth.in");
			const pdpId = extractOrangeHealthProductId(parsedUrl);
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
		} catch {
			// Ignore URL parse issues.
		}

		return pdp || items.length > 0 ? { ...(pdp ? { pdp } : {}), items } : null;
	}
}
