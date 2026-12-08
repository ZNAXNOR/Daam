import {
	BatchIngestResponseSchema,
	type MiniVerdict,
	type ProductIngestItem,
} from "@daam/contracts";
import {
	extractCarouselCard,
	extractSearchCard,
	type AmazonCarouselSelectors,
	type AmazonSearchSelectors,
} from "../extractors/amazonCards";
import type { BatchIngestMessage } from "./messages";
import { logger } from "../logger";
import { insertMiniBadge } from "../ui/components/MiniBadge";
import { sendRuntimeMessage } from "../utils/messaging";

type HarvestCard = {
	element: Element;
	source: "search" | "carousel";
};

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
	searchSelectors?: AmazonSearchSelectors;
	carouselSelectors?: AmazonCarouselSelectors;
	mainProductId?: string | null;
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
	private readonly idleWindow = window as IdleWindow;
	private readonly badgeUpdates = new Map<string, MiniVerdict>();
	private carouselObserver: IntersectionObserver | null = null;
	private idleScheduled = false;
	private isScrolling = false;
	private badgeFrameScheduled = false;
	private flushTimer: ReturnType<typeof setTimeout> | null = null;
	private retryTimer: ReturnType<typeof setTimeout> | null = null;
	private scrollTimer: ReturnType<typeof setTimeout> | null = null;
	private addedSubtreeTimer: ReturnType<typeof setTimeout> | null = null;
	private flushing = false;

	constructor(private readonly options: BatchHarvesterOptions) {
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
		} else {
			this.observeCarousels();
		}
		this.observeAddedNodes();
		window.addEventListener("scroll", this.handleScroll, { passive: true });
	}

	rescanSearch(reset = false): void {
		if (this.options.pageType === "listing") {
			if (reset) {
				this.resetSearchState();
			}
			this.scanSearch();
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
		if (this.addedSubtreeTimer !== null) {
			clearTimeout(this.addedSubtreeTimer);
			this.addedSubtreeTimer = null;
		}
	}

	private readonly handleScroll = (): void => {
		this.isScrolling = true;
		if (this.scrollTimer !== null) {
			clearTimeout(this.scrollTimer);
		}
		this.scrollTimer = setTimeout(() => {
			this.isScrolling = false;
			this.scheduleIdleWork();
		}, 120);
	};

	private scanSearch(): void {
		const selectors = this.options.searchSelectors;
		if (!selectors) {
			return;
		}
		this.enqueueCards(document, selectors.card, "search");
	}

	private observeAddedNodes(): void {
		const root = document.querySelector("#a-page") ?? document.body;
		if (!root) {
			return;
		}

		const observer = new MutationObserver((records) => {
			for (const record of records) {
				for (const node of record.addedNodes) {
					if (
						node instanceof Element &&
						!node.closest(".daam-mini-badge, [data-daam-ui='true']")
					) {
						this.pendingAddedSubtrees.add(node);
					}
				}
			}
			if (this.pendingAddedSubtrees.size === 0) {
				return;
			}
			if (this.addedSubtreeTimer !== null) {
				clearTimeout(this.addedSubtreeTimer);
			}
			this.addedSubtreeTimer = setTimeout(() => {
				this.addedSubtreeTimer = null;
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
						}
					}
					return;
				}
				const selectors = this.options.carouselSelectors;
				if (selectors) {
					for (const subtree of subtrees) {
						this.enqueueAddedSubtree(subtree, selectors.card, "carousel");
					}
				}
			}, 500);
		});
		observer.observe(root, {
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

	private enqueueCards(root: ParentNode, selectors: string[], source: HarvestCard["source"]): void {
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
		if (this.queuedElements.has(element)) {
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
			(deadline.didTimeout ? processed < 5 : deadline.timeRemaining() > 5)
		) {
			const card = this.queue.shift();
			if (!card) {
				continue;
			}
			this.queuedElements.delete(card.element);
			this.processCard(card);
			processed += 1;
		}

		if (this.queue.length > 0) {
			this.scheduleIdleWork();
		}
		if (this.pendingItems.size > 0) {
			this.debounceFlush();
		}
		this.scheduleBadgeUpdates();
	};

	private processCard(card: HarvestCard): void {
		if (!card.element.isConnected) {
			return;
		}
		if (
			this.options.pageType === "pdp" &&
			card.element.closest(PDP_PROTECTED_CARD_SELECTOR)
		) {
			return;
		}
		const item =
			card.source === "search"
				? this.options.searchSelectors &&
					extractSearchCard(card.element, this.options.searchSelectors)
				: this.options.carouselSelectors &&
					extractCarouselCard(card.element, this.options.carouselSelectors);
		if (!item || this.capturedAsins.has(item.productId)) {
			if (item) {
				this.addCardReference(item.productId, card.element);
				const verdict = this.cachedVerdicts.get(item.productId);
				if (verdict) {
					this.badgeUpdates.set(item.productId, verdict);
				}
			}
			return;
		}

		this.capturedAsins.add(item.productId);
		this.addCardReference(item.productId, card.element);
		this.pendingItems.set(item.productId, item);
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
		if (this.retryTimer !== null) {
			return;
		}
		if (this.flushTimer !== null) {
			clearTimeout(this.flushTimer);
		}
		this.flushTimer = setTimeout(() => {
			this.flushTimer = null;
			void this.flushPendingBatch();
		}, 2_000);
	}

	private scheduleRetryFlush(batchRetries: number): void {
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
		}, 3_000);
	}

	private requeueFailedItems(items: ProductIngestItem[], batchRetries: number): void {
		for (const item of items) {
			this.pendingItems.set(item.productId, item);
			this.capturedAsins.delete(item.productId);
		}
		if (batchRetries < 1) {
			this.scheduleRetryFlush(batchRetries + 1);
		}
	}

	private async flushPendingBatch(batchRetries = 0): Promise<void> {
		if (this.flushing || this.pendingItems.size === 0) {
			return;
		}
		this.flushing = true;
		let failed = false;
		const items = [...this.pendingItems.values()].slice(0, 60);
		for (const item of items) {
			this.pendingItems.delete(item.productId);
		}

		try {
			const message: BatchIngestMessage = {
				type: "INGEST_BATCH",
				platform: "amazon_in",
				items,
			};
			const response: unknown = await sendRuntimeMessage(message);
			const parsed = BatchIngestResponseSchema.safeParse(response);
			if (!parsed.success) {
				logger.dataFetchFailed();
				failed = true;
				this.requeueFailedItems(items, batchRetries);
				return;
			}
			for (const item of items) {
				this.capturedAsins.add(item.productId);
			}
			for (const [productId, verdict] of Object.entries(parsed.data.verdicts)) {
				this.cachedVerdicts.set(productId, verdict);
				this.badgeUpdates.set(productId, verdict);
			}
			this.scheduleBadgeUpdates();
		} catch {
			logger.dataSendFailed();
			failed = true;
			this.requeueFailedItems(items, batchRetries);
		} finally {
			this.flushing = false;
			if (!failed && this.pendingItems.size > 0) {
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
