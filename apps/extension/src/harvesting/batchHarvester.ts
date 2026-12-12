import {
	BatchIngestResponseSchema,
	type MiniVerdict,
	type ProductIngestItem,
} from "@daam/contracts";
import {
	extractAnchorFallbackCard,
	extractCarouselCard,
	extractSearchCard,
	findAnchorFallbackCards,
	type AmazonCarouselSelectors,
	type AmazonSearchSelectors,
} from "../extractors/amazonCards";
import type { BatchIngestMessage } from "./messages";
import { logger } from "../logger";
import { insertMiniBadge } from "../ui/components/MiniBadge";
import { sendRuntimeMessage } from "../utils/messaging";

type HarvestCard = {
	element: Element;
	source: "search" | "search-anchor" | "carousel";
};

type ExtractedCardSource = "search" | "carousel";

type IdleDeadlineLike = {
	timeRemaining(): number;
	didTimeout: boolean;
};

type IdleWindow = Window & {
	requestIdleCallback?: (
		callback: (deadline: IdleDeadlineLike) => void,
		options?: { timeout: number },
	) => number;
};

interface BatchHarvesterOptions {
	pageType: "listing" | "pdp";
	selectorDebugEnabled?: boolean;
	searchSelectors?: AmazonSearchSelectors;
	carouselSelectors?: AmazonCarouselSelectors;
	mainProductId?: string | null;
	onDevCardProcessed?: (
		card: Element,
		item: ProductIngestItem | null,
		source: ExtractedCardSource,
	) => void;
	onDevCardError?: (card: Element, source: ExtractedCardSource, error: unknown) => void;
	onDevExtractionCycleComplete?: () => void;
}

const PDP_PROTECTED_CARD_SELECTOR =
	"#leftCol, #centerCol, #rightCol, #twister, #tp-inline-twister-dim-values-container, #buybox";

export class BatchHarvester {
	private readonly capturedAsins = new Set<string>();
	private readonly cardsByAsin = new Map<string, Set<Element>>();
	private readonly cachedVerdicts = new Map<string, MiniVerdict>();
	private readonly pendingItems = new Map<string, ProductIngestItem>();
	private readonly queue: HarvestCard[] = [];
	private queuedElements = new WeakSet<Element>();
	private readonly pendingAddedSubtrees = new Set<Element>();
	private needsFullRescan = false;
	private readonly idleWindow = window as IdleWindow;
	private readonly badgeUpdates = new Map<string, MiniVerdict>();
	private carouselObserver: IntersectionObserver | null = null;
	private addedNodesObserver: MutationObserver | null = null;
	private idleScheduled = false;
	private isScrolling = false;
	private badgeFrameScheduled = false;
	private flushTimer: ReturnType<typeof setTimeout> | null = null;
	private retryTimer: ReturnType<typeof setTimeout> | null = null;
	private hydrationRetryTimer: ReturnType<typeof setTimeout> | null = null;
	private scrollTimer: ReturnType<typeof setTimeout> | null = null;
	private addedSubtreeTimer: ReturnType<typeof setTimeout> | null = null;
	private flushing = false;
	private devCallbackErrorLogged = false;
	private selectorDebugEnabled = false;
	private selectorDebugTimer: ReturnType<typeof setTimeout> | null = null;
	private failedCards = new Map<Element, HarvestCard["source"]>();
	private readonly hydrationRetryCards = new Map<Element, HarvestCard["source"]>();
	private cardRetryCounts = new WeakMap<Element, number>();

	constructor(private readonly options: BatchHarvesterOptions) {
		this.selectorDebugEnabled = options.selectorDebugEnabled ?? false;
		this.seedMainProductId(options.mainProductId);
	}

	seedMainProductId(productId: string | null | undefined): void {
		const mainProductId = productId?.trim().toUpperCase();
		if (mainProductId) {
			this.capturedAsins.add(mainProductId);
		}
	}

	start(): void {
		if (this.options.pageType === "listing") {
			this.scanSearch();
			if (this.options.carouselSelectors) {
				this.observeCarousels();
			}
		} else {
			this.observeCarousels();
		}
		this.observeAddedNodes();
		window.addEventListener("scroll", this.handleScroll, { passive: true });
	}

	setSelectorDebugEnabled(enabled: boolean): void {
		this.selectorDebugEnabled = enabled;
		if (this.selectorDebugTimer !== null) {
			clearTimeout(this.selectorDebugTimer);
			this.selectorDebugTimer = null;
		}
		if (!enabled) {
			if (import.meta.env.DEV) {
				void import("../dev/amazonSelectorDebug").then(({ clearAmazonSelectorDebug }) => {
					clearAmazonSelectorDebug(document);
				});
			}
			return;
		}
		this.refreshSelectorDebugOverlay();
	}

	rescanSearch(reset = false): void {
		if (this.options.pageType === "listing") {
			if (reset) {
				this.resetSearchState();
			}
			this.scanSearch();
			if (this.options.carouselSelectors) {
				this.observeCarousels();
			}
		}
	}

	resetSearchState(): void {
		if (this.options.pageType !== "listing") {
			return;
		}
		this.capturedAsins.clear();
		this.cardsByAsin.clear();
		this.queuedElements = new WeakSet<Element>();
		this.queue.length = 0;
		this.badgeUpdates.clear();
		this.pendingAddedSubtrees.clear();
		this.needsFullRescan = false;
		this.failedCards.clear();
		this.hydrationRetryCards.clear();
		this.cardRetryCounts = new WeakMap<Element, number>();
		if (this.addedSubtreeTimer !== null) {
			clearTimeout(this.addedSubtreeTimer);
			this.addedSubtreeTimer = null;
		}
		if (this.hydrationRetryTimer !== null) {
			clearTimeout(this.hydrationRetryTimer);
			this.hydrationRetryTimer = null;
		}
	}

	private readonly handleScroll = (): void => {
		this.isScrolling = true;
		if (this.scrollTimer !== null) {
			clearTimeout(this.scrollTimer);
		}
		this.scrollTimer = setTimeout(() => {
			this.isScrolling = false;
			this.retryFailedCards();
			this.scheduleIdleWork();
			if (import.meta.env.DEV) {
				this.runDevCallback(() => this.options.onDevExtractionCycleComplete?.());
			}
		}, 120);
	};

	private scanSearch(): void {
		const selectors = this.options.searchSelectors;
		if (!selectors) {
			return;
		}
		this.enqueueCards(document, selectors.card, "search");
		for (const card of findAnchorFallbackCards(document, this.capturedAsins)) {
			this.enqueueCardElement(card, "search-anchor");
		}
		this.scheduleIdleWork();
		if (this.hydrationRetryTimer === null) {
			this.hydrationRetryTimer = setTimeout(() => {
				this.hydrationRetryTimer = null;
				this.retryFailedCards();
			}, 1_500);
		}
	}

	teardown(): void {
		if (this.selectorDebugTimer !== null) {
			clearTimeout(this.selectorDebugTimer);
			this.selectorDebugTimer = null;
		}
		if (this.scrollTimer !== null) {
			clearTimeout(this.scrollTimer);
			this.scrollTimer = null;
		}
		if (this.addedSubtreeTimer !== null) {
			clearTimeout(this.addedSubtreeTimer);
			this.addedSubtreeTimer = null;
		}
		if (this.flushTimer !== null) {
			clearTimeout(this.flushTimer);
			this.flushTimer = null;
		}
		if (this.retryTimer !== null) {
			clearTimeout(this.retryTimer);
			this.retryTimer = null;
		}
		if (this.hydrationRetryTimer !== null) {
			clearTimeout(this.hydrationRetryTimer);
			this.hydrationRetryTimer = null;
		}
		this.pendingAddedSubtrees.clear();
		this.needsFullRescan = false;
		this.addedNodesObserver?.disconnect();
		this.carouselObserver?.disconnect();
		this.addedNodesObserver = null;
		this.carouselObserver = null;
		window.removeEventListener("scroll", this.handleScroll);
		if (import.meta.env.DEV) {
			void import("../dev/amazonSelectorDebug").then(({ clearAmazonSelectorDebug }) => {
				clearAmazonSelectorDebug(document);
			});
		}
	}

	private observeAddedNodes(): void {
		const root = document.querySelector("#a-page") ?? document.body;
		if (!root) {
			return;
		}

		this.addedNodesObserver = new MutationObserver((records) => {
			for (const record of records) {
				for (const node of record.addedNodes) {
					if (
						!(node instanceof Element) ||
						node.closest(".daam-mini-badge, [data-daam-ui='true']")
					) {
						continue;
					}
					if (this.pendingAddedSubtrees.size >= 150) {
						this.needsFullRescan = true;
						break;
					}
					this.pendingAddedSubtrees.add(node);
					if (this.pendingAddedSubtrees.size >= 150) {
						this.needsFullRescan = true;
						break;
					}
				}
				if (this.needsFullRescan) {
					break;
				}
			}
			if (this.pendingAddedSubtrees.size === 0 && !this.needsFullRescan) {
				return;
			}
			if (this.addedSubtreeTimer !== null) {
				clearTimeout(this.addedSubtreeTimer);
			}
			this.addedSubtreeTimer = setTimeout(() => {
				this.addedSubtreeTimer = null;
				if (this.needsFullRescan) {
					this.needsFullRescan = false;
					this.pendingAddedSubtrees.clear();
					this.rescanCards();
					if (import.meta.env.DEV) {
						this.runDevCallback(() => this.options.onDevExtractionCycleComplete?.());
					}
					return;
				}
				const pendingSubtrees = new Set(this.pendingAddedSubtrees);
				this.pendingAddedSubtrees.clear();
				const subtrees = [...pendingSubtrees].filter((subtree) => {
					if (!subtree.isConnected) {
						return false;
					}
					for (
						let parent = subtree.parentElement;
						parent;
						parent = parent.parentElement
					) {
						if (pendingSubtrees.has(parent)) {
							return false;
						}
					}
					return true;
				});
				if (this.options.pageType === "listing") {
					const selectors = this.options.searchSelectors;
					if (selectors) {
						for (const subtree of subtrees) {
							this.enqueueAddedSubtree(subtree, selectors.card, "search");
							for (const card of findAnchorFallbackCards(
								subtree,
								this.capturedAsins,
							)) {
								this.enqueueCardElement(card, "search-anchor");
							}
						}
					}
					const carouselSelectors = this.options.carouselSelectors;
					if (carouselSelectors) {
						for (const subtree of subtrees) {
							this.enqueueAddedSubtree(subtree, carouselSelectors.card, "carousel");
						}
					}
					this.scheduleIdleWork();
					if (import.meta.env.DEV) {
						this.runDevCallback(() => this.options.onDevExtractionCycleComplete?.());
					}
					return;
				}
				const selectors = this.options.carouselSelectors;
				if (selectors) {
					for (const subtree of subtrees) {
						this.enqueueAddedSubtree(subtree, selectors.card, "carousel");
					}
					if (import.meta.env.DEV) {
						this.runDevCallback(() => this.options.onDevExtractionCycleComplete?.());
					}
				}
			}, 500);
		});
		this.addedNodesObserver.observe(root, {
			childList: true,
			subtree: true,
			attributes: false,
			characterData: false,
		});
	}

	private observeCarousels(): void {
		const selectors = this.options.carouselSelectors;
		if (!selectors) {
			return;
		}
		this.carouselObserver?.disconnect();
		this.carouselObserver = null;
		this.enqueueCards(document, selectors.card, "carousel");
		const containers = new Set<Element>();
		for (const selector of selectors.containers) {
			try {
				for (const container of document.querySelectorAll(selector)) {
					containers.add(container);
				}
			} catch {
				continue;
			}
		}

		if (typeof IntersectionObserver === "undefined") {
			for (const container of containers) {
				this.scanCarouselContainer(container);
			}
			return;
		}

		this.carouselObserver = new IntersectionObserver(
			(entries, observer) => {
				for (const entry of entries) {
					if (!entry.isIntersecting) {
						continue;
					}
					observer.unobserve(entry.target);
					this.scanCarouselContainer(entry.target);
				}
			},
			{ rootMargin: "200px" },
		);
		for (const container of containers) {
			this.carouselObserver.observe(container);
		}
	}

	private scanCarouselContainer(container: Element): void {
		const selectors = this.options.carouselSelectors;
		if (selectors) {
			this.enqueueCards(container, selectors.card, "carousel");
		}
	}

	private enqueueCards(
		root: ParentNode,
		selectors: string[],
		source: HarvestCard["source"],
	): void {
		const elements = new Set<Element>();
		for (const selector of selectors) {
			try {
				if (root instanceof Element && root.matches(selector)) {
					elements.add(root);
				}
				for (const element of root.querySelectorAll(selector)) {
					elements.add(element);
				}
			} catch {
				continue;
			}
		}
		for (const element of elements) {
			this.enqueueCardElement(element, source);
		}
		this.scheduleIdleWork();
	}

	private enqueueAddedSubtree(
		subtree: Element,
		selectors: string[],
		source: HarvestCard["source"],
	): void {
		this.enqueueCards(subtree, selectors, source);
		if (subtree.closest(".daam-mini-badge, [data-daam-ui='true']")) {
			return;
		}

		const ancestors = new Set<Element>();
		for (const selector of selectors) {
			try {
				const ancestor = subtree.closest(selector);
				if (ancestor && ancestor !== subtree) {
					ancestors.add(ancestor);
				}
			} catch {
				continue;
			}
		}
		for (const ancestor of ancestors) {
			this.enqueueCardElement(ancestor, source);
		}
		this.scheduleIdleWork();
	}

	private enqueueCardElement(element: Element, source: HarvestCard["source"]): void {
		if (this.queuedElements.has(element) || this.failedCards.has(element)) {
			return;
		}
		this.queuedElements.add(element);
		this.queue.push({ element, source });
	}

	private scheduleIdleWork(): void {
		if (this.idleScheduled || this.isScrolling || this.queue.length === 0) {
			return;
		}
		this.idleScheduled = true;
		if (this.idleWindow.requestIdleCallback) {
			this.idleWindow.requestIdleCallback(this.processIdleSlice, { timeout: 1_000 });
			return;
		}
		setTimeout(() => {
			const startedAt = performance.now();
			this.processIdleSlice({
				didTimeout: false,
				timeRemaining: () => Math.max(0, 8 - (performance.now() - startedAt)),
			});
		}, 100);
	}

	private readonly processIdleSlice = (deadline: IdleDeadlineLike): void => {
		this.idleScheduled = false;
		if (this.isScrolling) {
			return;
		}

		let processed = 0;
		while (
			this.queue.length > 0 &&
			!this.isScrolling &&
			(deadline.didTimeout ? processed < 25 : deadline.timeRemaining() > 5)
		) {
			const card = this.queue.shift();
			if (!card) {
				continue;
			}
			this.queuedElements.delete(card.element);
			let item: ProductIngestItem | null;
			try {
				item = this.processCard(card);
			} catch (error) {
				const source = card.source === "carousel" ? "carousel" : "search";
				if (import.meta.env.DEV && this.options.onDevCardError) {
					this.runDevCallback(() =>
						this.options.onDevCardError?.(card.element, source, error),
					);
					processed += 1;
					continue;
				}
				throw error;
			}
			if (import.meta.env.DEV) {
				const source = card.source === "carousel" ? "carousel" : "search";
				this.runDevCallback(() =>
					this.options.onDevCardProcessed?.(card.element, item, source),
				);
			}
			processed += 1;
		}

		if (this.queue.length > 0) {
			this.scheduleIdleWork();
		}
		if (this.pendingItems.size > 0) {
			this.debounceFlush();
		}
		this.scheduleBadgeUpdates();
		if (import.meta.env.DEV) {
			this.runDevCallback(() => this.options.onDevExtractionCycleComplete?.());
			this.refreshSelectorDebugOverlay();
		}
	};

	private processCard(card: HarvestCard): ProductIngestItem | null {
		if (!card.element.isConnected) {
			return null;
		}
		if (this.options.pageType === "pdp" && card.element.closest(PDP_PROTECTED_CARD_SELECTOR)) {
			return null;
		}
		const item: ProductIngestItem | null =
			card.source === "search"
				? this.options.searchSelectors
					? extractSearchCard(card.element, this.options.searchSelectors)
					: null
				: card.source === "search-anchor"
					? extractAnchorFallbackCard(card.element)
					: this.options.carouselSelectors
						? extractCarouselCard(card.element, this.options.carouselSelectors)
						: null;
		if (!item) {
			this.queuedElements.delete(card.element);
			this.failedCards.set(card.element, card.source);
			if ((this.cardRetryCounts.get(card.element) ?? 0) < 2) {
				this.hydrationRetryCards.set(card.element, card.source);
			} else {
				this.hydrationRetryCards.delete(card.element);
			}
			return null;
		}
		this.failedCards.delete(card.element);
		this.hydrationRetryCards.delete(card.element);
		if (this.capturedAsins.has(item.productId)) {
			this.addCardReference(item.productId, card.element);
			const verdict = this.cachedVerdicts.get(item.productId);
			if (verdict) {
				this.badgeUpdates.set(item.productId, verdict);
			}
			return item;
		}

		this.capturedAsins.add(item.productId);
		this.addCardReference(item.productId, card.element);
		this.pendingItems.set(item.productId, item);
		return item;
	}

	private runDevCallback(callback: () => void | undefined): void {
		try {
			callback();
		} catch (error) {
			if (!this.devCallbackErrorLogged) {
				this.devCallbackErrorLogged = true;
				console.debug("[Daam snapshot] Development instrumentation failed.", error);
			}
		}
	}

	private refreshSelectorDebugOverlay(): void {
		if (!import.meta.env.DEV || !this.selectorDebugEnabled) {
			return;
		}
		if (this.selectorDebugTimer !== null) {
			return;
		}
		this.selectorDebugTimer = setTimeout(() => {
			this.selectorDebugTimer = null;
			const render = () => {
				const extractedCards = [...this.cardsByAsin.values()].flatMap((cards) => [
					...cards,
				]);
				const capturedAsins = new Set(this.capturedAsins);
				void import("../dev/amazonSelectorDebug").then(({ updateAmazonSelectorDebug }) => {
					updateAmazonSelectorDebug(
						document,
						extractedCards,
						[...this.failedCards.keys()],
						capturedAsins,
					);
				});
			};
			if (this.idleWindow.requestIdleCallback) {
				this.idleWindow.requestIdleCallback(() => render(), { timeout: 1_500 });
			} else {
				render();
			}
		}, 1_000);
	}

	private addCardReference(productId: string, element: Element): void {
		let cards = this.cardsByAsin.get(productId);
		if (!cards) {
			cards = new Set<Element>();
			this.cardsByAsin.set(productId, cards);
		}
		cards.add(element);
	}

	private debounceFlush(): void {
		if (this.retryTimer !== null || this.flushing) {
			return;
		}
		if (this.pendingItems.size >= 20) {
			if (this.flushTimer !== null) {
				clearTimeout(this.flushTimer);
				this.flushTimer = null;
			}
			void this.flushPendingBatch();
			return;
		}
		if (this.flushTimer !== null) {
			return;
		}
		this.flushTimer = setTimeout(() => {
			this.flushTimer = null;
			void this.flushPendingBatch();
		}, 2_000);
	}

	private scheduleRetryFlush(batchRetries: number, delayMs: number): void {
		if (this.flushTimer !== null) {
			clearTimeout(this.flushTimer);
			this.flushTimer = null;
		}
		if (this.retryTimer !== null) {
			clearTimeout(this.retryTimer);
		}
		this.retryTimer = setTimeout(() => {
			this.retryTimer = null;
			void this.flushPendingBatch(batchRetries);
		}, delayMs);
	}

	private requeueFailedItems(items: ProductIngestItem[], batchRetries: number): void {
		if (batchRetries >= 3) {
			for (const item of items) {
				this.capturedAsins.add(item.productId);
				for (const card of this.cardsByAsin.get(item.productId) ?? []) {
					this.failedCards.set(card, item.source === "carousel" ? "carousel" : "search");
				}
			}
			if (import.meta.env.DEV) {
				console.warn("[Daam] Batch retries exhausted.");
			}
			return;
		}
		for (const item of items) {
			this.pendingItems.set(item.productId, item);
			this.capturedAsins.delete(item.productId);
			for (const card of this.cardsByAsin.get(item.productId) ?? []) {
				this.failedCards.set(card, item.source === "carousel" ? "carousel" : "search");
			}
		}
		this.scheduleRetryFlush(batchRetries + 1, 3_000 * 2 ** batchRetries);
	}

	private retryFailedCards(): void {
		for (const [card, source] of this.hydrationRetryCards) {
			if (!card.isConnected) {
				this.hydrationRetryCards.delete(card);
				this.failedCards.delete(card);
				continue;
			}
			const retries = this.cardRetryCounts.get(card) ?? 0;
			if (retries >= 2) {
				this.hydrationRetryCards.delete(card);
				continue;
			}
			this.cardRetryCounts.set(card, retries + 1);
			this.hydrationRetryCards.delete(card);
			this.enqueueCardForRetry(card, source);
		}
		this.scheduleIdleWork();
	}

	private enqueueCardForRetry(card: Element, source: HarvestCard["source"]): void {
		if (this.queuedElements.has(card)) {
			return;
		}
		this.queuedElements.add(card);
		this.queue.push({ element: card, source });
	}

	private rescanCards(): void {
		if (this.options.pageType === "listing") {
			this.scanSearch();
			if (this.options.carouselSelectors) {
				this.observeCarousels();
			}
			return;
		}
		this.observeCarousels();
	}

	private async flushPendingBatch(batchRetries = 0): Promise<void> {
		if (this.flushing || this.pendingItems.size === 0) {
			return;
		}
		this.flushing = true;
		const items = [...this.pendingItems.values()].slice(0, 20);
		for (const item of items) {
			this.pendingItems.delete(item.productId);
		}

		try {
			const message: BatchIngestMessage = {
				type: "INGEST_BATCH",
				batchId: crypto.randomUUID(),
				platform: "amazon_in",
				items,
			};
			const response: unknown = await sendRuntimeMessage(message);
			const parsed = BatchIngestResponseSchema.safeParse(response);
			if (!parsed.success) {
				logger.dataFetchFailed();
				if (typeof response === "object" && response !== null && "errorCode" in response) {
					for (const item of items) {
						for (const card of this.cardsByAsin.get(item.productId) ?? []) {
							this.failedCards.set(
								card,
								item.source === "carousel" ? "carousel" : "search",
							);
						}
					}
					return;
				}
				this.requeueFailedItems(items, batchRetries);
				return;
			}
			for (const item of items) {
				this.capturedAsins.add(item.productId);
				for (const card of this.cardsByAsin.get(item.productId) ?? []) {
					this.failedCards.delete(card);
				}
			}
			for (const [productId, verdict] of Object.entries(parsed.data.verdicts)) {
				this.cachedVerdicts.set(productId, verdict);
				this.badgeUpdates.set(productId, verdict);
			}
			this.scheduleBadgeUpdates();
		} catch {
			logger.dataSendFailed();
			this.requeueFailedItems(items, batchRetries);
		} finally {
			this.flushing = false;
			if (this.pendingItems.size > 0 && this.retryTimer === null) {
				this.debounceFlush();
			}
		}
	}

	private scheduleBadgeUpdates(): void {
		if (this.badgeFrameScheduled || this.badgeUpdates.size === 0) {
			return;
		}
		this.badgeFrameScheduled = true;
		requestAnimationFrame(() => {
			this.badgeFrameScheduled = false;
			for (const [productId, verdict] of this.badgeUpdates) {
				const cards = this.cardsByAsin.get(productId);
				if (!cards) {
					continue;
				}
				for (const card of cards) {
					if (card.isConnected) {
						const selectors =
							this.options.pageType === "listing"
								? this.options.searchSelectors?.price
								: this.options.carouselSelectors?.price;
						if (selectors) {
							insertMiniBadge(card, selectors, verdict);
						}
					}
				}
			}
			this.badgeUpdates.clear();
		});
	}
}
