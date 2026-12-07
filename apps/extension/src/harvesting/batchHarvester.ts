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
	pageType: "search" | "pdp";
	searchSelectors?: AmazonSearchSelectors;
	carouselSelectors?: AmazonCarouselSelectors;
	mainProductId?: string | null;
}

export class BatchHarvester {
	private readonly capturedAsins = new Set<string>();
	private readonly cardsByAsin = new Map<string, Set<Element>>();
	private readonly cachedVerdicts = new Map<string, MiniVerdict>();
	private readonly pendingItems = new Map<string, ProductIngestItem>();
	private readonly queue: HarvestCard[] = [];
	private readonly queuedElements = new Set<Element>();
	private readonly idleWindow = window as IdleWindow;
	private readonly badgeUpdates = new Map<string, MiniVerdict>();
	private carouselObserver: IntersectionObserver | null = null;
	private idleScheduled = false;
	private isScrolling = false;
	private badgeFrameScheduled = false;
	private flushTimer: ReturnType<typeof setTimeout> | null = null;
	private scrollTimer: ReturnType<typeof setTimeout> | null = null;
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
		if (this.options.pageType === "search") {
			this.scanSearch();
		} else {
			this.observeCarousels();
		}
		window.addEventListener("scroll", this.handleScroll, { passive: true });
	}

	rescanSearch(): void {
		if (this.options.pageType === "search") {
			this.scanSearch();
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
		this.enqueueCards(document, [selectors.card], "search");
	}

	private observeCarousels(): void {
		const selectors = this.options.carouselSelectors;
		if (!selectors) {
			return;
		}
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
				for (const element of root.querySelectorAll(selector)) {
					elements.add(element);
				}
			} catch {
				continue;
			}
		}
		for (const element of elements) {
			if (this.queuedElements.has(element)) {
				continue;
			}
			this.queuedElements.add(element);
			this.queue.push({ element, source });
		}
		this.scheduleIdleWork();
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

		while (this.queue.length > 0 && deadline.timeRemaining() > 5 && !this.isScrolling) {
			const card = this.queue.shift();
			if (!card) {
				continue;
			}
			this.queuedElements.delete(card.element);
			this.processCard(card);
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
		if (this.flushTimer !== null) {
			clearTimeout(this.flushTimer);
		}
		this.flushTimer = setTimeout(() => {
			this.flushTimer = null;
			void this.flushPendingBatch();
		}, 2_000);
	}

	private async flushPendingBatch(): Promise<void> {
		if (this.flushing || this.pendingItems.size === 0) {
			return;
		}
		this.flushing = true;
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
			const response: unknown = await browser.runtime.sendMessage(message);
			const parsed = BatchIngestResponseSchema.safeParse(response);
			if (!parsed.success) {
				logger.dataFetchFailed();
				this.releaseItems(items);
				return;
			}
			for (const [productId, verdict] of Object.entries(parsed.data.verdicts)) {
				this.cachedVerdicts.set(productId, verdict);
				this.badgeUpdates.set(productId, verdict);
			}
			this.scheduleBadgeUpdates();
		} catch {
			logger.dataSendFailed();
			this.releaseItems(items);
		} finally {
			this.flushing = false;
			if (this.pendingItems.size > 0) {
				this.debounceFlush();
			}
		}
	}

	private releaseItems(items: ProductIngestItem[]): void {
		for (const item of items) {
			this.capturedAsins.delete(item.productId);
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
							this.options.pageType === "search"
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
