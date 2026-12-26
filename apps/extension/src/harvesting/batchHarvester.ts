import {
	BatchIngestResponseSchema,
	BatchVerdictsResponseSchema,
	type BatchTelemetry,
	type MiniVerdict,
	type ProductIngestItem,
} from "@daam/contracts";
import type { BatchIngestMessage, GetMiniVerdictsMessage } from "./messages";
import type { CarouselSelectors, PlatformAdapter } from "./platformAdapter";
import { logger } from "../logger";
import { insertMiniBadges } from "../ui/components/MiniBadge";
import { sendRuntimeMessage } from "../utils/messaging";
import {
	createExtensionScheduler,
	DEFAULT_PAGE_QUIET_GRACE_MS,
	type ExtensionScheduler,
	FRAME_BUDGET_MS,
	waitForPageQuiet,
} from "../utils/scheduler";

type HarvestCard = {
	element: Element;
	source: "search" | "search-anchor" | "carousel";
};

type ExtractedCardSource = "search" | "carousel";

const VIEWPORT_ROOT_MARGIN = "250px";
const VERDICT_DEBOUNCE_MS = 100;
const MAX_VERDICTS_PER_REQUEST = 20;
const MAX_BADGES_PER_FRAME = 3;
const MAX_CACHED_VERDICTS = 500;
const MUTATION_SETTLE_MS = 1_500;
const ANCHOR_FALLBACK_QUIET_MS = 2_000;
const DEV_QUIET_CYCLE_MS = 3_000;

interface BatchHarvesterOptions {
	adapter: PlatformAdapter;
	pageType: "listing" | "pdp";
	enableCarousels?: boolean;
	chipsDisabled?: boolean;
	selectorDebugEnabled?: boolean;
	mainProductId?: string | null;
	selectorVersion: string;
	isExcludedUrl: (url: string) => boolean;
	onDevCardProcessed?: (
		card: Element,
		item: ProductIngestItem | null,
		source: ExtractedCardSource,
	) => void;
	onDevCardError?: (card: Element, source: ExtractedCardSource, error: unknown) => void;
	onDevExtractionCycleComplete?: () => void;
	onDevDebugOverlayUpdate?: (
		extractedCards: Element[],
		failedCards: Element[],
		capturedIds: Set<string>,
	) => void;
	onDevDebugOverlayClear?: () => void;
}

export class BatchHarvester {
	private readonly capturedAsins = new Set<string>();
	private readonly cardsByAsin = new Map<string, Set<Element>>();
	private readonly cachedVerdicts = new Map<string, MiniVerdict>();
	private readonly pendingItems = new Map<string, ProductIngestItem>();
	private readonly observedAsins = new Set<string>();
	private readonly validAsins = new Set<string>();
	private readonly matchedCards = new Set<Element>();
	private readonly telemetryOnlySent = new Set<string>();
	private readonly visibleQueue: HarvestCard[] = [];
	private readonly offscreenQueue: HarvestCard[] = [];
	private queuedElements = new WeakSet<Element>();
	private observedViewportCards = new WeakSet<Element>();
	private readonly visibleCards = new Set<Element>();
	private readonly pendingVerdictIds = new Set<string>();
	private readonly inFlightVerdictIds = new Set<string>();
	private readonly badgeUpdates = new Map<string, MiniVerdict>();

	private viewportObserver: IntersectionObserver | null = null;
	private carouselObserver: IntersectionObserver | null = null;
	private addedNodesObserver: MutationObserver | null = null;
	private scheduler: ExtensionScheduler | null = null;
	private unsubscribeVisibility: (() => void) | null = null;
	private abortController: AbortController | null = null;

	private visibleHarvestRunning = false;
	private offscreenHarvestRunning = false;
	private backseatReady = false;
	private domDirty = false;
	private dirtyWhileHidden = false;
	private anchorFallbackRanForCycle = false;
	private devCycleCompletedForRoute = false;
	private breakageScanCompletedForRoute = false;
	private badgeFrameScheduled = false;
	private flushing = false;
	private devCallbackErrorLogged = false;
	private selectorDebugEnabled = false;
	private chipsDisabled = false;

	private verdictFetchTimer: ReturnType<typeof setTimeout> | null = null;
	private flushTimer: ReturnType<typeof setTimeout> | null = null;
	private hydrationRetryTimer: ReturnType<typeof setTimeout> | null = null;
	private mutationSettleTimer: ReturnType<typeof setTimeout> | null = null;
	private anchorFallbackTimer: ReturnType<typeof setTimeout> | null = null;
	private devQuietTimer: ReturnType<typeof setTimeout> | null = null;
	private selectorDebugTimer: ReturnType<typeof setTimeout> | null = null;

	private failedCards = new Map<Element, HarvestCard["source"]>();
	private readonly hydrationRetryCards = new Map<Element, HarvestCard["source"]>();
	private cardRetryCounts = new WeakMap<Element, number>();

	constructor(private readonly options: BatchHarvesterOptions) {
		this.selectorDebugEnabled = options.selectorDebugEnabled ?? false;
		this.chipsDisabled = options.chipsDisabled ?? false;
		this.seedMainProductId(options.mainProductId);
	}

	setChipsDisabled(disabled: boolean): void {
		this.chipsDisabled = disabled;
		if (disabled && typeof document !== "undefined") {
			this.badgeUpdates.clear();
			for (const el of document.querySelectorAll("[data-daam-mini-badge]")) {
				el.remove();
			}
		}
	}

	seedMainProductId(productId: string | null | undefined): void {
		const mainProductId = productId?.trim().toUpperCase();
		if (mainProductId) {
			this.capturedAsins.add(mainProductId);
		}
	}

	private getActiveCarouselSelectors(): CarouselSelectors | null {
		const enabled = this.options.enableCarousels ?? this.options.pageType === "pdp";
		return enabled ? this.options.adapter.getCarouselSelectors() : null;
	}

	private cacheVerdict(productId: string, verdict: MiniVerdict): void {
		if (this.cachedVerdicts.size >= MAX_CACHED_VERDICTS && !this.cachedVerdicts.has(productId)) {
			const oldestKey = this.cachedVerdicts.keys().next().value;
			if (oldestKey) {
				this.cachedVerdicts.delete(oldestKey);
			}
		}
		this.cachedVerdicts.set(productId, verdict);
	}

	start(): void {
		this.abortController?.abort();
		this.abortController = new AbortController();
		this.unsubscribeVisibility?.();
		this.scheduler?.dispose();
		this.scheduler = createExtensionScheduler();
		this.unsubscribeVisibility = this.scheduler.visibility.onVisibilityChange((visible) => {
			if (!visible || !this.dirtyWhileHidden) {
				return;
			}
			this.dirtyWhileHidden = false;
			if (this.backseatReady) {
				this.scheduleMutationSettle();
			}
		});

		// Fast Read Lane: observe existing cards immediately for viewport-only verdict fetches & badges.
		this.initViewportObserver();
		this.observeExistingViewportCards();

		// Deaf & dumb MutationObserver for dynamic updates.
		this.observeAddedNodes();

		// Backseat Write Lane: defer full scraping & POST ingestion until page is quiet.
		void this.startBackseatLane(this.abortController.signal);
	}

	private async startBackseatLane(signal: AbortSignal): Promise<void> {
		await waitForPageQuiet(DEFAULT_PAGE_QUIET_GRACE_MS, signal);
		if (signal.aborted) {
			return;
		}
		this.backseatReady = true;
		if (this.options.pageType === "listing") {
			this.scanSearch(false);
			if (this.getActiveCarouselSelectors()) {
				this.observeCarousels();
			}
		} else {
			this.observeCarousels();
		}
		this.scheduleQuietAnchorFallback();
		this.scheduleDevQuietCycle();
	}

	setSelectorDebugEnabled(enabled: boolean): void {
		this.selectorDebugEnabled = enabled;
		if (this.selectorDebugTimer !== null) {
			clearTimeout(this.selectorDebugTimer);
			this.selectorDebugTimer = null;
		}
		if (!enabled) {
			if (import.meta.env.DEV) {
				this.options.onDevDebugOverlayClear?.();
			}
			return;
		}
		this.refreshSelectorDebugOverlay();
	}

	setDevDebugOverlayCallbacks(callbacks: {
		onDevDebugOverlayUpdate?: BatchHarvesterOptions["onDevDebugOverlayUpdate"];
		onDevDebugOverlayClear?: BatchHarvesterOptions["onDevDebugOverlayClear"];
	}): void {
		this.options.onDevDebugOverlayUpdate = callbacks.onDevDebugOverlayUpdate;
		this.options.onDevDebugOverlayClear = callbacks.onDevDebugOverlayClear;
	}

	rescanSearch(reset = false): void {
		if (this.options.pageType !== "listing") {
			return;
		}
		if (reset) {
			this.resetSearchState();
		}
		this.observeExistingViewportCards();
		if (this.backseatReady) {
			this.scanSearch(true);
			if (this.getActiveCarouselSelectors()) {
				this.observeCarousels();
			}
		}
	}

	resetSearchState(): void {
		if (this.options.pageType !== "listing") {
			return;
		}
		this.scheduler?.cancelLane("P1");
		this.scheduler?.cancelLane("P2");
		this.capturedAsins.clear();
		this.observedAsins.clear();
		this.validAsins.clear();
		this.matchedCards.clear();
		this.cardsByAsin.clear();
		this.telemetryOnlySent.clear();
		this.inFlightVerdictIds.clear();
		this.cachedVerdicts.clear();
		this.queuedElements = new WeakSet<Element>();
		this.observedViewportCards = new WeakSet<Element>();
		this.visibleCards.clear();
		this.pendingVerdictIds.clear();
		this.visibleQueue.length = 0;
		this.offscreenQueue.length = 0;
		this.badgeUpdates.clear();
		this.domDirty = false;
		this.dirtyWhileHidden = false;
		this.anchorFallbackRanForCycle = false;
		this.devCycleCompletedForRoute = false;
		this.breakageScanCompletedForRoute = false;
		this.failedCards.clear();
		this.hydrationRetryCards.clear();
		this.cardRetryCounts = new WeakMap<Element, number>();
		this.clearBackseatTimers();
	}

	/**
	 * Sweeps disconnected DOM elements from internal collections and unobserves them
	 * so Amazon pagination/filtering never leaks detached DOM subtrees.
	 */
	pruneDetachedElements(): number {
		let pruned = 0;
		const unobserve = (el: Element): void => {
			this.viewportObserver?.unobserve(el);
			this.carouselObserver?.unobserve(el);
		};

		for (const [productId, cards] of this.cardsByAsin) {
			for (const card of cards) {
				if (!card.isConnected) {
					cards.delete(card);
					unobserve(card);
					pruned += 1;
				}
			}
			if (cards.size === 0) {
				this.cardsByAsin.delete(productId);
			}
		}

		for (const card of this.matchedCards) {
			if (!card.isConnected) {
				this.matchedCards.delete(card);
				unobserve(card);
				pruned += 1;
			}
		}

		for (const card of this.visibleCards) {
			if (!card.isConnected) {
				this.visibleCards.delete(card);
				unobserve(card);
				pruned += 1;
			}
		}

		for (const card of this.failedCards.keys()) {
			if (!card.isConnected) {
				this.failedCards.delete(card);
				unobserve(card);
				pruned += 1;
			}
		}

		for (const card of this.hydrationRetryCards.keys()) {
			if (!card.isConnected) {
				this.hydrationRetryCards.delete(card);
				unobserve(card);
				pruned += 1;
			}
		}

		return pruned;
	}

	private clearBackseatTimers(): void {
		if (this.verdictFetchTimer !== null) {
			clearTimeout(this.verdictFetchTimer);
			this.verdictFetchTimer = null;
		}
		if (this.mutationSettleTimer !== null) {
			clearTimeout(this.mutationSettleTimer);
			this.mutationSettleTimer = null;
		}
		if (this.anchorFallbackTimer !== null) {
			clearTimeout(this.anchorFallbackTimer);
			this.anchorFallbackTimer = null;
		}
		if (this.hydrationRetryTimer !== null) {
			clearTimeout(this.hydrationRetryTimer);
			this.hydrationRetryTimer = null;
		}
		if (this.devQuietTimer !== null) {
			clearTimeout(this.devQuietTimer);
			this.devQuietTimer = null;
		}
	}

	teardown(): void {
		this.abortController?.abort();
		this.abortController = null;
		this.unsubscribeVisibility?.();
		this.unsubscribeVisibility = null;
		this.scheduler?.dispose();
		this.scheduler = null;

		if (this.selectorDebugTimer !== null) {
			clearTimeout(this.selectorDebugTimer);
			this.selectorDebugTimer = null;
		}
		if (this.flushTimer !== null) {
			clearTimeout(this.flushTimer);
			this.flushTimer = null;
		}
		this.clearBackseatTimers();

		this.cardsByAsin.clear();
		this.matchedCards.clear();
		this.visibleCards.clear();
		this.failedCards.clear();
		this.hydrationRetryCards.clear();
		this.cachedVerdicts.clear();
		this.capturedAsins.clear();
		this.observedAsins.clear();
		this.validAsins.clear();
		this.telemetryOnlySent.clear();
		this.inFlightVerdictIds.clear();
		this.pendingVerdictIds.clear();
		this.pendingItems.clear();
		this.badgeUpdates.clear();
		this.visibleQueue.length = 0;
		this.offscreenQueue.length = 0;
		this.queuedElements = new WeakSet<Element>();
		this.observedViewportCards = new WeakSet<Element>();
		this.cardRetryCounts = new WeakMap<Element, number>();

		this.addedNodesObserver?.disconnect();
		this.carouselObserver?.disconnect();
		this.viewportObserver?.disconnect();
		this.addedNodesObserver = null;
		this.carouselObserver = null;
		this.viewportObserver = null;
		if (import.meta.env.DEV) {
			this.options.onDevDebugOverlayClear?.();
		}
	}

	private initViewportObserver(): void {
		this.viewportObserver?.disconnect();
		this.viewportObserver = null;
		if (typeof IntersectionObserver === "undefined") {
			return;
		}
		this.viewportObserver = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (entry.isIntersecting) {
						this.visibleCards.add(entry.target);
						this.handleCardEnteredViewport(entry.target);
					} else {
						this.visibleCards.delete(entry.target);
					}
				}
			},
			{ rootMargin: VIEWPORT_ROOT_MARGIN },
		);
	}

	private observeCardInViewport(element: Element): void {
		if (this.observedViewportCards.has(element)) {
			return;
		}
		this.observedViewportCards.add(element);
		if (this.viewportObserver) {
			this.viewportObserver.observe(element);
		} else {
			this.visibleCards.add(element);
			this.handleCardEnteredViewport(element);
		}
	}

	private observeExistingViewportCards(): void {
		if (this.options.pageType === "listing") {
			const compiled = this.options.adapter.getCompiledCardSelector();
			if (compiled) {
				try {
					for (const card of document.querySelectorAll(compiled)) {
						this.observeCardInViewport(card);
					}
				} catch {
					for (const selector of this.options.adapter.getSearchCardSelectors()) {
						try {
							for (const card of document.querySelectorAll(selector)) {
								this.observeCardInViewport(card);
							}
						} catch {
							continue;
						}
					}
				}
			}
		}
		const carousel = this.getActiveCarouselSelectors();
		if (carousel) {
			for (const selector of carousel.card) {
				try {
					for (const card of document.querySelectorAll(selector)) {
						this.observeCardInViewport(card);
					}
				} catch {
					continue;
				}
			}
		}
	}

	private handleCardEnteredViewport(card: Element): void {
		const productId = this.options.adapter.extractCardProductId(card);
		if (!productId) {
			return;
		}
		this.observedAsins.add(productId);
		this.addCardReference(productId, card);
		const cached = this.cachedVerdicts.get(productId);
		if (cached) {
			this.badgeUpdates.set(productId, cached);
			this.scheduleBadgeUpdates();
			return;
		}
		if (
			!this.pendingVerdictIds.has(productId) &&
			!this.inFlightVerdictIds.has(productId)
		) {
			this.pendingVerdictIds.add(productId);
			this.scheduleVerdictFetch();
		}
	}

	private scheduleVerdictFetch(): void {
		if (this.verdictFetchTimer !== null || this.pendingVerdictIds.size === 0) {
			return;
		}
		this.verdictFetchTimer = setTimeout(() => {
			this.verdictFetchTimer = null;
			if (this.scheduler) {
				void this.scheduler.schedule("P0", () => this.flushVerdictFetch());
			} else {
				void this.flushVerdictFetch();
			}
		}, VERDICT_DEBOUNCE_MS);
	}

	private async flushVerdictFetch(): Promise<void> {
		if (this.pendingVerdictIds.size === 0) {
			return;
		}
		const ids = [...this.pendingVerdictIds];
		this.pendingVerdictIds.clear();
		const locationKey = this.options.adapter.getLocationKey?.(document) ?? undefined;

		for (let offset = 0; offset < ids.length; offset += MAX_VERDICTS_PER_REQUEST) {
			const chunk = ids.slice(offset, offset + MAX_VERDICTS_PER_REQUEST);
			for (const id of chunk) {
				this.inFlightVerdictIds.add(id);
			}
			try {
				const message: GetMiniVerdictsMessage = {
					type: "GET_MINI_VERDICTS",
					platform: this.options.adapter.platform,
					ids: chunk,
					...(locationKey ? { locationKey } : {}),
				};
				const response = await sendRuntimeMessage<unknown>(message);
				const parsed = BatchVerdictsResponseSchema.safeParse(response);
				if (parsed.success) {
					for (const [productId, verdict] of Object.entries(parsed.data.verdicts)) {
						this.cacheVerdict(productId, verdict);
						this.badgeUpdates.set(productId, verdict);
					}
					this.scheduleBadgeUpdates();
				}
			} catch {
				// Fast read lane must never throw or block page interaction.
			} finally {
				for (const id of chunk) {
					this.inFlightVerdictIds.delete(id);
				}
			}
		}
	}

	private scanSearch(includeAnchorFallback: boolean): void {
		const compiled = this.options.adapter.getCompiledCardSelector();
		if (compiled) {
			this.enqueueCardsByCompiledSelector(document, compiled, "search");
		} else {
			const cardSelectors = this.options.adapter.getSearchCardSelectors();
			if (cardSelectors.length > 0) {
				this.enqueueCards(document, cardSelectors, "search");
			}
		}
		if (includeAnchorFallback) {
			this.runQuietAnchorFallback();
		}
		this.scheduleBackgroundHarvest();
		if (this.hydrationRetryTimer === null) {
			this.hydrationRetryTimer = setTimeout(() => {
				this.hydrationRetryTimer = null;
				this.retryFailedCards();
			}, 1_500);
		}
	}

	private runQuietAnchorFallback(): void {
		if (this.options.pageType !== "listing" || this.anchorFallbackRanForCycle) {
			return;
		}
		this.anchorFallbackRanForCycle = true;
		const execute = (): void => {
			if (this.abortController?.signal.aborted) {
				return;
			}
			for (const card of this.options.adapter.findAnchorFallbackCards(
				document,
				this.capturedAsins,
			)) {
				this.observeCardInViewport(card);
				this.enqueueCardElement(card, "search-anchor");
			}
			this.scheduleBackgroundHarvest();
			this.scheduleQuietBreakageCheck();
		};
		if (this.scheduler) {
			void this.scheduler.schedule("P2", execute, {
				signal: this.abortController?.signal,
			});
		} else {
			execute();
		}
	}

	private scheduleQuietAnchorFallback(): void {
		if (this.options.pageType !== "listing") {
			return;
		}
		if (this.anchorFallbackTimer !== null) {
			clearTimeout(this.anchorFallbackTimer);
		}
		this.anchorFallbackTimer = setTimeout(() => {
			this.anchorFallbackTimer = null;
			if (!this.domDirty && !this.anchorFallbackRanForCycle) {
				this.runQuietAnchorFallback();
			}
		}, ANCHOR_FALLBACK_QUIET_MS);
	}

	private scheduleQuietBreakageCheck(): void {
		if (
			this.options.pageType !== "listing" ||
			this.breakageScanCompletedForRoute ||
			!this.scheduler
		) {
			return;
		}
		void this.scheduler.schedule(
			"P2",
			() => {
				if (
					this.breakageScanCompletedForRoute ||
					document.visibilityState !== "visible" ||
					this.visibleQueue.length > 0 ||
					this.offscreenQueue.length > 0 ||
					this.hydrationRetryCards.size > 0 ||
					this.pendingItems.size > 0
				) {
					return;
				}
				this.breakageScanCompletedForRoute = true;
				this.collectAsins(document, this.observedAsins);
				this.maybeSendBreakageTelemetry();
			},
			{ signal: this.abortController?.signal },
		);
	}

	private scheduleDevQuietCycle(): void {
		if (!import.meta.env.DEV || this.devCycleCompletedForRoute) {
			return;
		}
		if (this.devQuietTimer !== null) {
			clearTimeout(this.devQuietTimer);
		}
		this.devQuietTimer = setTimeout(() => {
			this.devQuietTimer = null;
			if (
				this.devCycleCompletedForRoute ||
				this.domDirty ||
				this.visibleQueue.length > 0 ||
				this.offscreenQueue.length > 0
			) {
				return;
			}
			const runDevCycle = (): void => {
				if (this.devCycleCompletedForRoute) {
					return;
				}
				this.devCycleCompletedForRoute = true;
				this.runDevCallback(() => this.options.onDevExtractionCycleComplete?.());
			};
			if (this.scheduler) {
				void this.scheduler.schedule("P2", runDevCycle, {
					signal: this.abortController?.signal,
				});
			} else {
				runDevCycle();
			}
		}, DEV_QUIET_CYCLE_MS);
	}

	private isIgnoredMutationNode(node: Node): boolean {
		if (!(node instanceof Element)) {
			return true;
		}
		return (
			node.classList.contains("daam-mini-badge") ||
			node.classList.contains("daam-mini-badge-host") ||
			node.hasAttribute("data-daam-ui")
		);
	}

	private scheduleMutationSettle(): void {
		if (this.mutationSettleTimer !== null) {
			clearTimeout(this.mutationSettleTimer);
		}
		this.mutationSettleTimer = setTimeout(() => {
			this.mutationSettleTimer = null;
			this.domDirty = false;
			if (!this.backseatReady || document.hidden) {
				if (document.hidden) {
					this.dirtyWhileHidden = true;
				}
				return;
			}
			this.pruneDetachedElements();
			this.rescanCards();
			this.scheduleQuietAnchorFallback();
			this.scheduleDevQuietCycle();
		}, MUTATION_SETTLE_MS);
	}

	/**
	 * Deaf & dumb MutationObserver: zero querySelectorAll, closest, or anchor fallback calls.
	 * Ignores mutations when tab is hidden and debounces a single quiet scan after 1,500ms.
	 */
	private observeAddedNodes(): void {
		const root = document.body ?? document.documentElement;
		if (!root) {
			return;
		}

		this.addedNodesObserver = new MutationObserver((records) => {
			if (document.hidden) {
				this.dirtyWhileHidden = true;
				return;
			}
			let sawRelevantMutation = false;
			for (const record of records) {
				if (record.target instanceof Element && !this.isIgnoredMutationNode(record.target)) {
					for (const node of record.addedNodes) {
						if (!this.isIgnoredMutationNode(node)) {
							sawRelevantMutation = true;
							break;
						}
					}
				}
				if (sawRelevantMutation) {
					break;
				}
			}
			if (!sawRelevantMutation) {
				return;
			}

			this.domDirty = true;
			this.anchorFallbackRanForCycle = false;
			this.breakageScanCompletedForRoute = false;
			this.scheduleMutationSettle();

			if (this.backseatReady) {
				this.scheduleQuietAnchorFallback();
				this.scheduleDevQuietCycle();
			}
		});
		this.addedNodesObserver.observe(root, {
			childList: true,
			subtree: true,
			attributes: false,
			characterData: false,
		});
	}

	private observeCarousels(): void {
		const selectors = this.getActiveCarouselSelectors();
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
		const selectors = this.getActiveCarouselSelectors();
		if (selectors) {
			this.enqueueCards(container, selectors.card, "carousel");
		}
	}

	private enqueueCardsByCompiledSelector(
		root: ParentNode,
		compiledSelector: string,
		source: HarvestCard["source"],
	): void {
		try {
			if (root instanceof Element && root.matches(compiledSelector)) {
				this.observeCardInViewport(root);
				this.enqueueCardElement(root, source);
			}
			for (const element of root.querySelectorAll(compiledSelector)) {
				this.observeCardInViewport(element);
				this.enqueueCardElement(element, source);
			}
			this.scheduleBackgroundHarvest();
		} catch {
			this.enqueueCards(root, this.options.adapter.getSearchCardSelectors(), source);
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
			this.observeCardInViewport(element);
			this.enqueueCardElement(element, source);
		}
		this.scheduleBackgroundHarvest();
	}

	private enqueueCardElement(element: Element, source: HarvestCard["source"]): void {
		this.matchedCards.add(element);
		const quickId = this.options.adapter.extractCardProductId(element);
		if (quickId) {
			this.observedAsins.add(quickId);
		}
		if (this.queuedElements.has(element) || this.failedCards.has(element)) {
			return;
		}
		this.queuedElements.add(element);
		const card: HarvestCard = { element, source };
		if (this.visibleCards.has(element)) {
			this.visibleQueue.push(card);
		} else {
			this.offscreenQueue.push(card);
		}
	}

	private processQueuedCard(card: HarvestCard): void {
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
				return;
			}
			throw error;
		}
		if (import.meta.env.DEV) {
			const source = card.source === "carousel" ? "carousel" : "search";
			this.runDevCallback(() =>
				this.options.onDevCardProcessed?.(card.element, item, source),
			);
		}
	}

	private scheduleBackgroundHarvest(): void {
		if (!this.scheduler || !this.abortController) {
			return;
		}
		const signal = this.abortController.signal;

		if (!this.visibleHarvestRunning && this.visibleQueue.length > 0) {
			this.visibleHarvestRunning = true;
			void this.scheduler
				.runSlices(
					"P1",
					() => {
						const card = this.visibleQueue.shift();
						if (!card) {
							return false;
						}
						this.processQueuedCard(card);
						return this.visibleQueue.length > 0;
					},
					{
						budgetMs: FRAME_BUDGET_MS,
						signal,
						onSliceComplete: () => {
							if (this.pendingItems.size > 0) {
								this.debounceFlush();
							}
							this.scheduleBadgeUpdates();
						},
					},
				)
				.finally(() => {
					this.visibleHarvestRunning = false;
					if (this.visibleQueue.length > 0 && !signal.aborted) {
						this.scheduleBackgroundHarvest();
					}
				});
		}

		if (!this.offscreenHarvestRunning && this.offscreenQueue.length > 0) {
			this.offscreenHarvestRunning = true;
			void this.scheduler
				.runSlices(
					"P2",
					() => {
						const card = this.offscreenQueue.shift();
						if (!card) {
							return false;
						}
						this.processQueuedCard(card);
						return this.offscreenQueue.length > 0;
					},
					{
						budgetMs: FRAME_BUDGET_MS,
						signal,
						onSliceComplete: () => {
							if (this.pendingItems.size > 0) {
								this.debounceFlush();
							}
							this.scheduleBadgeUpdates();
						},
					},
				)
				.finally(() => {
					this.offscreenHarvestRunning = false;
					if (this.offscreenQueue.length > 0 && !signal.aborted) {
						this.scheduleBackgroundHarvest();
					} else if (!signal.aborted && this.visibleQueue.length === 0) {
						if (import.meta.env.DEV) {
							this.refreshSelectorDebugOverlay();
							this.scheduleDevQuietCycle();
						}
						this.scheduleQuietBreakageCheck();
					}
				});
		}
	}

	private collectAsins(root: ParentNode, target: Set<string>): void {
		if (root instanceof Element) {
			const ownId = this.options.adapter.extractCardProductId(root);
			if (ownId) {
				target.add(ownId);
			}
		}
		for (const element of root.querySelectorAll("[data-asin]")) {
			const asin = element.getAttribute("data-asin")?.trim().toUpperCase();
			if (asin && /^[A-Z0-9]{10}$/.test(asin)) {
				target.add(asin);
			}
		}
		for (const link of root.querySelectorAll<HTMLAnchorElement>(
			'a[href*="/dp/"], a[href*="/gp/product/"]',
		)) {
			const asin = link.href.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?]|$)/i)?.[1];
			if (asin) {
				target.add(asin.toUpperCase());
			}
		}
	}

	getTelemetryCounts(): BatchTelemetry {
		return {
			routePattern: this.options.adapter.normalizeRoutePattern(new URL(location.href)),
			uniqueAsins: this.observedAsins.size,
			cardsMatched: this.matchedCards.size,
			validItems: this.validAsins.size,
			failedCards: this.failedCards.size,
			selectorVersion: this.options.selectorVersion,
		};
	}

	getFailedCardElements(maximum = 5): Element[] {
		return [...this.failedCards.keys()]
			.filter((card) => card.isConnected)
			.slice(0, maximum);
	}

	private maybeSendBreakageTelemetry(): void {
		if (
			this.options.pageType !== "listing" ||
			this.options.isExcludedUrl(location.href) ||
			this.options.adapter.classifyPage(new URL(location.href), document) !== "listing" ||
			this.visibleQueue.length > 0 ||
			this.offscreenQueue.length > 0 ||
			this.hydrationRetryCards.size > 0 ||
			this.pendingItems.size > 0
		) {
			return;
		}
		const telemetry = this.getTelemetryCounts();
		if (telemetry.uniqueAsins < 3 || telemetry.validItems !== 0) {
			return;
		}
		const key = `${telemetry.routePattern}:${telemetry.selectorVersion}`;
		if (this.telemetryOnlySent.has(key)) {
			return;
		}
		this.telemetryOnlySent.add(key);
		void sendRuntimeMessage({
			type: "INGEST_BATCH",
			batchId: crypto.randomUUID(),
			platform: this.options.adapter.platform,
			items: [],
			telemetry,
		}).catch(() => logger.dataSendFailed());
	}

	private isLightweightValidItem(item: ProductIngestItem): boolean {
		return (
			typeof item.productId === "string" &&
			item.productId.trim().length > 0 &&
			typeof item.title === "string" &&
			item.title.trim().length > 0 &&
			typeof item.dealPrice === "number" &&
			Number.isInteger(item.dealPrice) &&
			item.dealPrice > 0 &&
			(item.mrp === undefined ||
				item.mrp === null ||
				(typeof item.mrp === "number" &&
					item.mrp > 0 &&
					item.dealPrice <= item.mrp * 1.05)) &&
			(item.couponDiscount === undefined ||
				item.couponDiscount === null ||
				(typeof item.couponDiscount === "number" &&
					item.couponDiscount >= 0 &&
					item.couponDiscount <= item.dealPrice))
		);
	}

	private processCard(card: HarvestCard): ProductIngestItem | null {
		if (!card.element.isConnected) {
			return null;
		}
		const protectedSelector = this.options.adapter.getProtectedContainerSelector();
		if (
			this.options.pageType === "pdp" &&
			protectedSelector &&
			card.element.closest(protectedSelector)
		) {
			return null;
		}
		const rawItem: ProductIngestItem | null =
			card.source === "search"
				? this.options.adapter.extractSearchCard(card.element)
				: card.source === "search-anchor"
					? this.options.adapter.extractAnchorFallbackCard(card.element)
					: this.options.adapter.extractCarouselCard(card.element);
		const locationKey =
			rawItem && !rawItem.locationKey
				? this.options.adapter.getLocationKey?.(document)
				: undefined;
		const item = rawItem && locationKey ? { ...rawItem, locationKey } : rawItem;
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
		if (!this.isLightweightValidItem(item)) {
			this.queuedElements.delete(card.element);
			this.failedCards.set(card.element, card.source);
			if (import.meta.env.DEV && this.options.onDevCardError) {
				const source = card.source === "carousel" ? "carousel" : "search";
				this.runDevCallback(() =>
					this.options.onDevCardError?.(
						card.element,
						source,
						new Error("Invalid extracted batch item price or required fields."),
					),
				);
			} else {
				logger.dataFetchFailed();
			}
			return null;
		}
		this.observedAsins.add(item.productId.toUpperCase());
		this.validAsins.add(item.productId.toUpperCase());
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

		const enrichedItem: ProductIngestItem = {
			...item,
			sourceConfidence: item.sourceConfidence ?? "listing_card",
		};
		this.capturedAsins.add(enrichedItem.productId);
		this.addCardReference(enrichedItem.productId, card.element);
		this.pendingItems.set(enrichedItem.productId, enrichedItem);
		const cachedVerdict = this.cachedVerdicts.get(item.productId);
		if (cachedVerdict) {
			this.badgeUpdates.set(item.productId, cachedVerdict);
		}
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
		if (!import.meta.env.DEV || !this.selectorDebugEnabled || document.hidden) {
			return;
		}
		if (this.selectorDebugTimer !== null) {
			return;
		}
		this.selectorDebugTimer = setTimeout(() => {
			this.selectorDebugTimer = null;
			if (document.hidden) {
				return;
			}
			const extractedCards = [...this.cardsByAsin.values()].flatMap((cards) => [...cards]);
			const capturedAsins = new Set(this.capturedAsins);
			this.options.onDevDebugOverlayUpdate?.(
				extractedCards,
				[...this.failedCards.keys()],
				capturedAsins,
			);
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
		if (this.flushing) {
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

	private markBatchCardsFailed(items: ProductIngestItem[]): void {
		for (const item of items) {
			for (const card of this.cardsByAsin.get(item.productId) ?? []) {
				this.failedCards.set(card, item.source === "carousel" ? "carousel" : "search");
			}
		}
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
		this.scheduleBackgroundHarvest();
	}

	private enqueueCardForRetry(card: Element, source: HarvestCard["source"]): void {
		if (this.queuedElements.has(card)) {
			return;
		}
		this.queuedElements.add(card);
		if (this.visibleCards.has(card)) {
			this.visibleQueue.push({ element: card, source });
		} else {
			this.offscreenQueue.push({ element: card, source });
		}
	}

	private rescanCards(): void {
		this.observeExistingViewportCards();
		if (this.options.pageType === "listing") {
			this.scanSearch(false);
			if (this.getActiveCarouselSelectors()) {
				this.observeCarousels();
			}
			return;
		}
		this.observeCarousels();
	}

	private async flushPendingBatch(): Promise<void> {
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
				platform: this.options.adapter.platform,
				items,
				telemetry: this.getTelemetryCounts(),
			};
			const response: unknown = await sendRuntimeMessage(message);
			const parsed = BatchIngestResponseSchema.safeParse(response);
			if (!parsed.success) {
				logger.dataFetchFailed();
				this.markBatchCardsFailed(items);
				return;
			}
			for (const item of items) {
				this.capturedAsins.add(item.productId);
				for (const card of this.cardsByAsin.get(item.productId) ?? []) {
					this.failedCards.delete(card);
				}
			}
			for (const [productId, verdict] of Object.entries(parsed.data.verdicts)) {
				this.cacheVerdict(productId, verdict);
				this.badgeUpdates.set(productId, verdict);
			}
			this.scheduleBadgeUpdates();
		} catch {
			logger.dataSendFailed();
			this.markBatchCardsFailed(items);
		} finally {
			this.flushing = false;
			if (this.pendingItems.size > 0) {
				this.debounceFlush();
			}
		}
	}

	private scheduleBadgeUpdates(): void {
		if (this.badgeFrameScheduled || this.badgeUpdates.size === 0) {
			return;
		}
		this.badgeFrameScheduled = true;
		const mountFrame = (): void => {
			this.badgeFrameScheduled = false;
			const selectors =
				this.options.pageType === "pdp"
					? (this.getActiveCarouselSelectors()?.price ??
						this.options.adapter.getPriceSelectors("listing"))
					: this.options.adapter.getPriceSelectors(this.options.pageType);
			if (selectors.length === 0) {
				this.badgeUpdates.clear();
				return;
			}

			const batch: Array<{
				card: Element;
				priceSelectors: string[];
				verdict: MiniVerdict;
			}> = [];
			for (const [productId, verdict] of this.badgeUpdates) {
				if (batch.length >= MAX_BADGES_PER_FRAME) {
					break;
				}
				const cards = this.cardsByAsin.get(productId);
				if (!cards) {
					this.badgeUpdates.delete(productId);
					continue;
				}
				let hasRemainingVisible = false;
				for (const card of cards) {
					if (!card.isConnected) {
						this.visibleCards.delete(card);
						cards.delete(card);
						continue;
					}
					if (!this.visibleCards.has(card)) {
						continue;
					}
					if (batch.length >= MAX_BADGES_PER_FRAME) {
						hasRemainingVisible = true;
						break;
					}
					batch.push({ card, priceSelectors: selectors, verdict });
				}
				if (!hasRemainingVisible) {
					this.badgeUpdates.delete(productId);
				}
			}

			if (!this.chipsDisabled && batch.length > 0) {
				insertMiniBadges(batch);
			}

			if (this.badgeUpdates.size > 0) {
				this.scheduleBadgeUpdates();
			}
		};

		requestAnimationFrame(() => {
			if (this.scheduler) {
				void this.scheduler.schedule("P0", mountFrame, {
					signal: this.abortController?.signal,
				});
			} else {
				mountFrame();
			}
		});
	}
}
