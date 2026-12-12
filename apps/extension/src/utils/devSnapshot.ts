import type { ProductIngestItem, ProductPayload } from "@daam/contracts";
import type bundledSelectors from "../config/selectors.json";

type AmazonSelectors = typeof bundledSelectors.amazon_in;
type CardSource = "search" | "carousel";

interface SnapshotMeta {
	url: string;
	issueId: string;
	sessionId: string;
	pageType: string;
	failureReason: string;
	timestamp: number;
	viewport: {
		width: number;
		height: number;
	};
}

interface SnapshotError {
	message: string;
	stack?: string;
}

interface SnapshotItem {
	productId: string;
	title: string;
	dealPrice: number | null;
	imageUrl?: string | null;
}

interface SnapshotDiagnostics {
	selectorHitCounts: Record<string, number>;
	extractedCount: number;
	totalUniqueAsins: number;
	matchedCardCount: number;
	missingFieldsCount: number;
	sampleExtractedItems: SnapshotItem[];
	errors: SnapshotError[];
}

interface SnapshotRequest {
	issueId: string;
	sessionId: string;
	meta: SnapshotMeta;
	diagnostics: SnapshotDiagnostics;
	domPrunedHtml: string;
	missedCardsHtml: string;
}

type PdpInspection =
	| { status: "ready"; payload: ProductPayload }
	| { status: "unavailable"; productId: string | null; reason: string; errorCode: string };

interface CardFields {
	hasTitle: boolean;
	hasPrice: boolean;
}

const SESSION_STORAGE_KEY = "daam:dev-snapshot-session";
const COLLECTOR_URL = "http://127.0.0.1:4567";
const REQUEST_TIMEOUT_MS = 2_000;
const PRODUCT_LINK_SELECTOR = 'a[href*="/dp/"], a[href*="/gp/product/"]';
const PRODUCT_PATH_PATTERN = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?]|$)/i;
const RUPEE_PRICE_PATTERN = /₹\s?[\d,]+(?:\.\d+)?/;
const sentSnapshotKeys = new Set<string>();
const sentResolveIds = new Set<string>();
const pendingResolveIds = new Set<string>();
const retryResolveIds = new Set<string>();
const issueRequestQueues = new Map<string, Promise<void>>();
const issueRequestVersions = new Map<string, number>();
let memorySessionId: string | null = null;
let collectorWarningLogged = false;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function getSessionId(): string {
	if (memorySessionId) {
		return memorySessionId;
	}
	try {
		const existing = sessionStorage.getItem(SESSION_STORAGE_KEY);
		if (existing) {
			memorySessionId = existing;
			return existing;
		}
	} catch {
		// In-memory identity remains available when session storage is restricted.
	}
	memorySessionId = crypto.randomUUID();
	try {
		sessionStorage.setItem(SESSION_STORAGE_KEY, memorySessionId);
	} catch {
		// The current content-script instance retains the generated identity.
	}
	return memorySessionId;
}

function normalizeSlug(value: string): string {
	return (
		value
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "") || "root"
	);
}

export function getPageType(url: URL): string {
	const pathname = url.pathname.toLowerCase();
	if (/^\/(?:dp|gp\/product)(?:\/|$)/.test(pathname)) {
		return "pdp";
	}
	if (/^\/deals(?:\/|$)/.test(pathname)) {
		return "deals";
	}
	if (/^\/gp\/bestsellers(?:\/|$)/.test(pathname)) {
		return "bestsellers";
	}
	if (/^\/s(?:\/|$)/.test(pathname)) {
		return "search";
	}
	if (pathname === "/") {
		return "homepage";
	}
	if (/^\/gp\/browse\.html$/.test(pathname)) {
		return "browse";
	}
	return "listing";
}

export function getIssueId(url: URL, pageType: string): string {
	const route =
		url.pathname
			.split("/")
			.filter(Boolean)
			.map(normalizeSlug)
			.join("-")
			.slice(0, 120)
			.replace(/-+$/g, "") || "home";
	const hostname = url.hostname.replace(/^www\./i, "").replace(/\./g, "-");
	return `${normalizeSlug(hostname)}__${route}__${normalizeSlug(pageType).slice(0, 40)}`;
}

export function pruneDom(element: Element): string {
	const clone = element.cloneNode(true) as Element;
	if (clone.matches("script, style, svg, noscript, iframe, link")) {
		return "";
	}
	clone
		.querySelectorAll("script, style, svg, noscript, iframe, link")
		.forEach((node) => node.remove());

	const ownerDocument = element.ownerDocument;
	const commentWalker = ownerDocument.createTreeWalker(clone, NodeFilter.SHOW_COMMENT);
	const comments: Comment[] = [];
	let currentNode = commentWalker.nextNode();
	while (currentNode) {
		comments.push(currentNode as Comment);
		currentNode = commentWalker.nextNode();
	}
	for (const comment of comments) {
		comment.remove();
	}

	const allowedAttribute = (name: string): boolean =>
		name === "id" ||
		name === "class" ||
		name === "href" ||
		name === "src" ||
		name === "alt" ||
		name === "title" ||
		name.startsWith("aria-") ||
		name.startsWith("data-");
	for (const node of [clone, ...clone.querySelectorAll("*")]) {
		for (const attribute of [...node.attributes]) {
			if (
				!allowedAttribute(attribute.name) ||
				/data:image\/[^;]+;base64,/i.test(attribute.value)
			) {
				node.removeAttribute(attribute.name);
			}
		}
	}

	const textWalker = ownerDocument.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
	let textNode = textWalker.nextNode();
	while (textNode) {
		const strippedText =
			textNode.nodeValue?.replace(
				/data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+/gi,
				"[inline image removed]",
			) ?? "";
		if (strippedText.length > 120) {
			textNode.nodeValue = `${strippedText.slice(0, 120)}…`;
		} else {
			textNode.nodeValue = strippedText;
		}
		textNode = textWalker.nextNode();
	}
	return clone.outerHTML;
}

function countSelectorHits(selectors: unknown): Record<string, number> {
	const counts: Record<string, number> = {};
	const visit = (value: unknown, keyPath: string): void => {
		if (Array.isArray(value)) {
			for (const selector of value) {
				if (typeof selector !== "string") {
					continue;
				}
				let count = 0;
				try {
					count = document.querySelectorAll(selector).length;
				} catch {
					count = 0;
				}
				counts[`${keyPath}: ${selector}`] = count;
			}
			return;
		}
		if (!isRecord(value)) {
			return;
		}
		for (const [key, nestedValue] of Object.entries(value)) {
			visit(nestedValue, keyPath ? `${keyPath}.${key}` : key);
		}
	};
	visit(selectors, "amazon_in");
	return counts;
}

function readProductAsins(root: ParentNode): Set<string> {
	const asins = new Set<string>();
	for (const link of root.querySelectorAll<HTMLAnchorElement>(PRODUCT_LINK_SELECTOR)) {
		const asin = link.href.match(PRODUCT_PATH_PATTERN)?.[1]?.toUpperCase();
		if (asin) {
			asins.add(asin);
		}
	}
	if (root instanceof Document) {
		const pathAsin = location.pathname.match(PRODUCT_PATH_PATTERN)?.[1]?.toUpperCase();
		const inputAsin = document
			.querySelector<HTMLInputElement>("input#ASIN, input[name='ASIN']")
			?.value.trim()
			.toUpperCase();
		for (const asin of [pathAsin, inputAsin]) {
			if (asin && /^[A-Z0-9]{10}$/.test(asin)) {
				asins.add(asin);
			}
		}
	}
	return asins;
}

function getElementAsins(element: Element): Set<string> {
	const asins = new Set<string>();
	const ownAsin = element.getAttribute("data-asin")?.trim().toUpperCase();
	if (ownAsin && /^[A-Z0-9]{10}$/.test(ownAsin)) {
		asins.add(ownAsin);
	}
	for (const link of element.querySelectorAll<HTMLAnchorElement>(PRODUCT_LINK_SELECTOR)) {
		const asin = link.href.match(PRODUCT_PATH_PATTERN)?.[1]?.toUpperCase();
		if (asin) {
			asins.add(asin);
		}
	}
	for (const node of element.querySelectorAll("[data-asin]")) {
		const asin = node.getAttribute("data-asin")?.trim().toUpperCase();
		if (asin && /^[A-Z0-9]{10}$/.test(asin)) {
			asins.add(asin);
		}
	}
	return asins;
}

function hasSelectorValue(root: Element, selectors: string[]): boolean {
	for (const selector of selectors) {
		try {
			const elements = [
				...(root.matches(selector) ? [root] : []),
				...root.querySelectorAll(selector),
			];
			if (
				elements.some((element) =>
					Boolean(
						element.getAttribute("data-csa-c-price-to-pay")?.trim() ||
						element.getAttribute("alt")?.trim() ||
						element.getAttribute("title")?.trim() ||
						element.textContent?.trim(),
					),
				)
			) {
				return true;
			}
		} catch {
			continue;
		}
	}
	return false;
}

function getCardFields(
	card: Element,
	source: CardSource,
	item: ProductIngestItem | null,
	selectors: AmazonSelectors,
): CardFields {
	const titleSelectors = source === "search" ? selectors.search.title : selectors.carousel.title;
	const priceSelectors = source === "search" ? selectors.search.price : selectors.carousel.price;
	const titleFallback = Boolean(
		card.querySelector("h1, h2, h3, h4")?.textContent?.trim() ||
		card.querySelector<HTMLAnchorElement>(PRODUCT_LINK_SELECTOR)?.textContent?.trim() ||
		card.querySelector("img[alt]")?.getAttribute("alt")?.trim(),
	);
	const priceFallback = RUPEE_PRICE_PATTERN.test(card.textContent ?? "");
	return {
		hasTitle:
			Boolean(item?.title.trim()) || hasSelectorValue(card, titleSelectors) || titleFallback,
		hasPrice:
			(typeof item?.dealPrice === "number" && item.dealPrice > 0) ||
			hasSelectorValue(card, priceSelectors) ||
			priceFallback,
	};
}

function getMissedCardContainers(extractedAsins: ReadonlySet<string>): Element[] {
	const containers: Element[] = [];
	const seenAsins = new Set<string>();
	for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href*="/dp/"]')) {
		const asin = link.href.match(/\/dp\/([A-Z0-9]{10})(?:[/?]|$)/i)?.[1]?.toUpperCase();
		if (!asin || extractedAsins.has(asin) || seenAsins.has(asin)) {
			continue;
		}
		let ancestor = link.parentElement;
		for (let depth = 1; ancestor && depth <= 5; depth += 1, ancestor = ancestor.parentElement) {
			if (depth < 2) {
				continue;
			}
			const uniqueAsins = getElementAsins(ancestor);
			if (uniqueAsins.size === 1 && uniqueAsins.has(asin)) {
				containers.push(ancestor);
				seenAsins.add(asin);
				break;
			}
		}
		if (containers.length >= 5) {
			break;
		}
	}
	return containers;
}

function normalizeError(error: unknown): SnapshotError {
	return error instanceof Error
		? {
				message: error.message || error.name || "Unknown error",
				...(error.stack ? { stack: error.stack } : {}),
			}
		: { message: String(error) };
}

function logCollectorUnavailable(): void {
	if (!collectorWarningLogged) {
		collectorWarningLogged = true;
		console.debug("[Daam snapshot] Local collector is unavailable.");
	}
}

function postJson(path: "/snapshot" | "/resolve", payload: unknown): Promise<boolean> {
	let body: string;
	try {
		body = JSON.stringify(payload);
	} catch {
		logCollectorUnavailable();
		return Promise.resolve(false);
	}
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
	return fetch(`${COLLECTOR_URL}${path}`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body,
		signal: controller.signal,
	})
		.then((response) => {
			if (!response.ok) {
				throw new Error(`Collector returned HTTP ${response.status}.`);
			}
			return true;
		})
		.catch(() => {
			logCollectorUnavailable();
			return false;
		})
		.finally(() => clearTimeout(timeout));
}

function postIssueJson(
	issueId: string,
	path: "/snapshot" | "/resolve",
	payload: unknown,
): Promise<boolean> {
	const previous = issueRequestQueues.get(issueId) ?? Promise.resolve();
	const request = previous
		.then(
			() => postJson(path, payload),
			() => postJson(path, payload),
		)
		.catch(() => {
			logCollectorUnavailable();
			return false;
		});
	const queue = request.then(
		() => undefined,
		() => undefined,
	);
	issueRequestQueues.set(issueId, queue);
	void queue.then(() => {
		if (issueRequestQueues.get(issueId) === queue) {
			issueRequestQueues.delete(issueId);
		}
	});
	return request;
}

function sendSnapshot(payload: SnapshotRequest): void {
	const key = `${payload.issueId}:${payload.meta.failureReason}`;
	if (sentSnapshotKeys.has(key)) {
		return;
	}
	sentResolveIds.delete(payload.issueId);
	retryResolveIds.delete(payload.issueId);
	issueRequestVersions.set(payload.issueId, (issueRequestVersions.get(payload.issueId) ?? 0) + 1);
	sentSnapshotKeys.add(key);
	void postIssueJson(payload.issueId, "/snapshot", payload);
}

function sendResolve(issueId: string, sessionId: string): void {
	if (sentResolveIds.has(issueId)) {
		return;
	}
	if (pendingResolveIds.has(issueId)) {
		retryResolveIds.add(issueId);
		return;
	}
	pendingResolveIds.add(issueId);
	const requestVersion = (issueRequestVersions.get(issueId) ?? 0) + 1;
	issueRequestVersions.set(issueId, requestVersion);
	for (const key of sentSnapshotKeys) {
		if (key.startsWith(`${issueId}:`)) {
			sentSnapshotKeys.delete(key);
		}
	}
	void postIssueJson(issueId, "/resolve", { issueId, sessionId })
		.then((success) => {
			if (success && issueRequestVersions.get(issueId) === requestVersion) {
				sentResolveIds.add(issueId);
			}
		})
		.finally(() => {
			pendingResolveIds.delete(issueId);
			if (retryResolveIds.delete(issueId)) {
				sendResolve(issueId, sessionId);
			}
		});
}

export class DevSnapshotTracker {
	private readonly matchedCards = new Map<Element, CardFields>();
	private readonly extractedItems = new Map<string, ProductIngestItem>();
	private readonly errors: SnapshotError[] = [];
	private pendingRuntimeError = false;
	private pdpProductId: string | null = null;
	private lastIssueId: string | null = null;
	private lastPageUrl: string | null = null;

	constructor(
		private readonly selectors: AmazonSelectors,
		private readonly isExcluded: (url: string) => boolean,
	) {}

	recordCard(card: Element, item: ProductIngestItem | null, source: CardSource): void {
		this.ensureCurrentIssue();
		this.matchedCards.set(card, getCardFields(card, source, item, this.selectors));
		if (item) {
			this.extractedItems.set(item.productId.toUpperCase(), item);
		}
	}

	recordCardError(card: Element, source: CardSource, error: unknown): void {
		this.ensureCurrentIssue();
		this.matchedCards.set(card, getCardFields(card, source, null, this.selectors));
		this.recordError(error);
	}

	completeCardCycle(): void {
		this.assess(this.pendingRuntimeError);
		this.pendingRuntimeError = false;
	}

	checkCurrentPage(): void {
		this.ensureCurrentIssue();
		this.assess(this.pendingRuntimeError);
		this.pendingRuntimeError = false;
	}

	recordPdpResult(result: PdpInspection): void {
		this.ensureCurrentIssue();
		const productId =
			result.status === "ready"
				? result.payload.productId
				: (result.productId ?? this.pdpProductIdFromPage());
		this.pdpProductId = productId?.toUpperCase() ?? null;
		if (result.status === "ready") {
			this.extractedItems.set(this.pdpProductId ?? result.payload.productId, {
				productId: result.payload.productId,
				title: result.payload.title,
				dealPrice: result.payload.dealPrice,
				...(result.payload.imageUrl ? { imageUrl: result.payload.imageUrl } : {}),
				currency: result.payload.currency,
				inStock: result.payload.inStock,
				timestamp: result.payload.timestamp,
				source: "pdp",
			});
			this.matchedCards.set(document.documentElement, {
				hasTitle: Boolean(result.payload.title.trim()),
				hasPrice: result.payload.dealPrice > 0,
			});
		} else if (result.errorCode === "OUT_OF_STOCK") {
			const url = new URL(location.href);
			this.errors.length = 0;
			sendResolve(getIssueId(url, getPageType(url)), getSessionId());
			return;
		} else {
			this.matchedCards.set(document.documentElement, {
				hasTitle: hasSelectorValue(document.documentElement, this.selectors.title),
				hasPrice: hasSelectorValue(document.documentElement, [
					...(this.selectors.buyBoxPrice ?? []),
					...this.selectors.dealPrice,
				]),
			});
		}
		this.assess(this.pendingRuntimeError);
		this.pendingRuntimeError = false;
	}

	recordPdpError(error: unknown): void {
		this.ensureCurrentIssue();
		this.pdpProductId = this.pdpProductIdFromPage();
		this.matchedCards.set(document.documentElement, {
			hasTitle: hasSelectorValue(document.documentElement, this.selectors.title),
			hasPrice: hasSelectorValue(document.documentElement, [
				...(this.selectors.buyBoxPrice ?? []),
				...this.selectors.dealPrice,
			]),
		});
		this.recordError(error);
		this.assess(true);
		this.pendingRuntimeError = false;
	}

	captureManual(): void {
		this.ensureCurrentIssue();
		if (this.isExcluded(location.href)) {
			return;
		}
		this.capture("MANUAL_CAPTURE");
	}

	private recordError(error: unknown): void {
		this.errors.push(normalizeError(error));
		this.pendingRuntimeError = true;
	}

	private ensureCurrentIssue(): void {
		const currentUrl = location.href;
		const url = new URL(currentUrl);
		const issueId = getIssueId(url, getPageType(url));
		if (issueId === this.lastIssueId && currentUrl === this.lastPageUrl) {
			return;
		}
		if (this.lastPageUrl !== null) {
			for (const key of sentSnapshotKeys) {
				if (key.startsWith(`${issueId}:`)) {
					sentSnapshotKeys.delete(key);
				}
			}
			sentResolveIds.delete(issueId);
			issueRequestVersions.set(issueId, (issueRequestVersions.get(issueId) ?? 0) + 1);
		}
		this.lastIssueId = issueId;
		this.lastPageUrl = currentUrl;
		this.matchedCards.clear();
		this.extractedItems.clear();
		this.errors.length = 0;
		this.pendingRuntimeError = false;
		this.pdpProductId = null;
	}

	private pdpProductIdFromPage(): string | null {
		return (
			location.pathname.match(PRODUCT_PATH_PATTERN)?.[1]?.toUpperCase() ??
			document
				.querySelector<HTMLInputElement>("input#ASIN, input[name='ASIN']")
				?.value.trim()
				.toUpperCase() ??
			null
		);
	}

	private assess(hadRuntimeError: boolean): void {
		if (this.isExcluded(location.href)) {
			return;
		}
		const url = new URL(location.href);
		const pageType = getPageType(url);
		const issueId = getIssueId(url, pageType);
		const totalAsins = readProductAsins(document);
		const extractedAsins = new Set(this.extractedItems.keys());
		const extractedCount = [...extractedAsins].filter((asin) => totalAsins.has(asin)).length;
		const totalUniqueAsins = totalAsins.size;
		const coverage = totalUniqueAsins > 0 ? extractedCount / totalUniqueAsins : 0;
		const missingFieldsCount = [...this.matchedCards.values()].filter(
			(fields) => !fields.hasTitle || !fields.hasPrice,
		).length;
		const matchedCardCount = this.matchedCards.size;
		const missingFieldRatio = matchedCardCount > 0 ? missingFieldsCount / matchedCardCount : 0;

		void hadRuntimeError;
		void coverage;
		void matchedCardCount;
		void missingFieldRatio;
		if (
			totalUniqueAsins > 0 &&
			coverage >= 0.6 &&
			missingFieldRatio < 0.5 &&
			!hadRuntimeError
		) {
			this.errors.length = 0;
			sendResolve(issueId, getSessionId());
		}
	}

	private capture(
		failureReason: string,
		counts?: Pick<
			SnapshotDiagnostics,
			"extractedCount" | "totalUniqueAsins" | "matchedCardCount" | "missingFieldsCount"
		>,
	): void {
		const url = new URL(location.href);
		const pageType = getPageType(url);
		const issueId = getIssueId(url, pageType);
		const asins = readProductAsins(document);
		const extractedAsins = new Set(this.extractedItems.keys());
		const extractedCount =
			counts?.extractedCount ?? [...extractedAsins].filter((asin) => asins.has(asin)).length;
		const totalUniqueAsins = counts?.totalUniqueAsins ?? asins.size;
		const missedCardsHtml = getMissedCardContainers(extractedAsins)
			.map((element) => pruneDom(element))
			.join("\n");
		const payload: SnapshotRequest = {
			issueId,
			sessionId: getSessionId(),
			meta: {
				url: url.href,
				issueId,
				sessionId: getSessionId(),
				pageType,
				failureReason,
				timestamp: Date.now(),
				viewport: { width: window.innerWidth, height: window.innerHeight },
			},
			diagnostics: {
				selectorHitCounts: countSelectorHits(this.selectors),
				extractedCount,
				totalUniqueAsins,
				matchedCardCount: counts?.matchedCardCount ?? this.matchedCards.size,
				missingFieldsCount:
					counts?.missingFieldsCount ??
					[...this.matchedCards.values()].filter(
						(fields) => !fields.hasTitle || !fields.hasPrice,
					).length,
				sampleExtractedItems: [...this.extractedItems.values()].slice(0, 5).map((item) => ({
					productId: item.productId,
					title: item.title,
					dealPrice: item.dealPrice ?? null,
					...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
				})),
				errors: [...this.errors],
			},
			domPrunedHtml: pruneDom(document.documentElement),
			missedCardsHtml,
		};
		sendSnapshot(payload);
	}
}

export function registerManualCaptureHotkey(tracker: DevSnapshotTracker): () => void {
	const handleKeydown = (event: KeyboardEvent): void => {
		if (event.altKey && event.shiftKey && event.code === "KeyS") {
			event.preventDefault();
			tracker.captureManual();
		}
	};
	window.addEventListener("keydown", handleKeydown);
	return () => window.removeEventListener("keydown", handleKeydown);
}
