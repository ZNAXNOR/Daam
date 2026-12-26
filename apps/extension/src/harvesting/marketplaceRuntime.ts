import type {
	ExclusionsConfig,
	ProductIngestItem,
	ProductIntelligenceResponse,
	ProductPayload,
	RequestedSnapshot,
	SelfHealSnapshotRequest,
	StorePlatform,
} from "@daam/contracts";
import {
	isProductIntelligenceResponse,
	RequestedSnapshotSchema,
	SelfHealSnapshotRequestSchema,
} from "@daam/contracts";
import { createIsolatedBridge, type BridgePayloadEvent } from "../bridge/isolatedBridge";
import { isPrivatePath } from "../bridge/privacyGuard";
import {
	BUNDLED_EXCLUSIONS as bundledExclusions,
	loadExclusions,
} from "../config/exclusionLoader";
import { getActiveSelectorVersion, loadSelectors } from "../config/selectorLoader";
import type { PageDiagnostic } from "../diagnostics";
import {
	DISABLED_CHIP_PLATFORMS_KEY,
	isPlatformChipDisabled,
	normalizeDisabledPlatforms,
} from "../config/postPrefs";
import { logger } from "../logger";
import { Chip, type ChipContext, type ChipState } from "../ui/components/Chip";
import { captureScopedDomHtml } from "../utils/domPruner";
import { sendRuntimeMessage } from "../utils/messaging";
import { watchForChanges } from "../utils/observer";
import {
	createExtensionScheduler,
	DEFAULT_PAGE_QUIET_GRACE_MS,
	waitForPageQuiet,
} from "../utils/scheduler";
import { BatchHarvester } from "./batchHarvester";
import type { PdpInspectionResult, PlatformAdapter } from "./platformAdapter";

const CHIP_HOST_ID = "daam-chip-host";
const ANCHOR_TIMEOUT_MS = 4_000;
const INTELLIGENCE_CACHE_TTL_MS = 15 * 60 * 1000;
const SELECTOR_DEBUG_KEY = "daam_selector_debug_enabled";
const MAX_UPLOADED_SNAPSHOT_FINGERPRINTS = 100;
const uploadedSnapshotFingerprints = new Set<string>();

export interface MarketplaceSnapshotTracker {
	recordCard: (
		card: Element,
		item: ProductIngestItem | null,
		source: "search" | "carousel",
	) => void;
	recordCardError: (
		card: Element,
		source: "search" | "carousel",
		error: unknown,
	) => void;
	completeCardCycle: () => void;
	recordPdpResult: (result: PdpInspectionResult) => void;
	recordPdpError: (error: unknown) => void;
	dispose: () => void;
}

export interface MarketplaceDevHooks {
	createSnapshotTracker?: (
		selectorConfig: unknown,
		isExcludedFn: (url: string) => boolean,
	) => MarketplaceSnapshotTracker | null;
	registerHotkey?: (tracker: MarketplaceSnapshotTracker) => () => void;
	onDebugOverlayUpdate?: (
		extractedCards: Element[],
		failedCards: Element[],
		capturedIds: Set<string>,
	) => void;
	onDebugOverlayClear?: () => void;
}

export interface MarketplaceRuntimeOptions {
	bridgeChannelToken?: string;
	enableCarouselsOnListing?: (url: URL) => boolean;
	getSelectorConfig?: (platform: StorePlatform) => Promise<unknown>;
	loadDevHooks?: () => Promise<MarketplaceDevHooks>;
}

interface NavigationApiLike {
	addEventListener(type: "navigate" | "navigatesuccess", listener: () => void): void;
	removeEventListener(type: "navigate" | "navigatesuccess", listener: () => void): void;
}

function getNavigationApi(): NavigationApiLike | null {
	const nav = (window as Window & { navigation?: NavigationApiLike }).navigation;
	if (
		nav &&
		typeof nav.addEventListener === "function" &&
		typeof nav.removeEventListener === "function"
	) {
		return nav;
	}
	return null;
}

export function mountChipHost(
	anchor: Element,
	host: HTMLElement,
	platform?: StorePlatform,
): void {
	if (platform && platform.startsWith("amazon")) {
		if (anchor.parentElement) {
			anchor.parentElement.insertBefore(host, anchor);
		} else {
			anchor.append(host);
		}
		return;
	}

	const isHorizontalFlexRow = (el: Element | null): boolean => {
		if (!el || typeof window === "undefined") {
			return false;
		}
		const style = window.getComputedStyle(el);
		const isFlex = style.display === "flex" || style.display === "inline-flex";
		return (
			isFlex &&
			(style.flexDirection === "row" || style.flexDirection === "row-reverse")
		);
	};

	const isInlineDisplay = (el: Element | null): boolean => {
		if (!el || typeof window === "undefined") {
			return false;
		}
		const display = window.getComputedStyle(el).display;
		return display === "inline" || display === "inline-block";
	};

	const isClickableWrapper = (el: Element | null): boolean => {
		if (!el) {
			return false;
		}
		const tag = el.tagName;
		if (tag === "A" || tag === "BUTTON" || el.getAttribute("role") === "button") {
			return true;
		}
		const tabIdx = el.getAttribute("tabindex");
		if (tabIdx !== null && tabIdx !== "-1") {
			return true;
		}
		if (typeof window !== "undefined") {
			return window.getComputedStyle(el).cursor === "pointer";
		}
		return false;
	};

	const isPriceAnchor = anchor.matches('[data-daam-pdp-price="1"]');
	const flipkartItemBlock =
		isPriceAnchor && platform?.startsWith("flipkart")
			? anchor.closest("[data-item-key]")
			: null;
	if (
		flipkartItemBlock &&
		flipkartItemBlock !== document.body &&
		flipkartItemBlock.tagName !== "MAIN" &&
		flipkartItemBlock.parentElement
	) {
		host.style.position = "relative";
		host.style.zIndex = "2147483647";
		flipkartItemBlock.insertAdjacentElement("afterend", host);
		return;
	}

	if (
		isPriceAnchor ||
		isHorizontalFlexRow(anchor.parentElement) ||
		isClickableWrapper(anchor.parentElement)
	) {
		let rowChild: Element = anchor;
		for (let depth = 0; depth < 8; depth += 1) {
			const parent = rowChild.parentElement;
			if (!parent || parent === document.body || parent.tagName === "MAIN") {
				break;
			}
			if (
				isHorizontalFlexRow(parent) ||
				isInlineDisplay(rowChild) ||
				isClickableWrapper(parent) ||
				isClickableWrapper(rowChild)
			) {
				rowChild = parent;
				continue;
			}
			break;
		}
		if (rowChild.parentElement) {
			host.style.position = "relative";
			host.style.zIndex = "2147483647";
			rowChild.insertAdjacentElement("afterend", host);
			return;
		}
	}

	if (anchor.parentElement) {
		anchor.parentElement.insertBefore(host, anchor);
	} else {
		anchor.append(host);
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isPrivacyBlocked(
	url: URL,
	adapter: PlatformAdapter,
	exclusions: ExclusionsConfig,
): boolean {
	if (isPrivatePath(url.pathname) || isPrivatePath(url.href)) {
		return true;
	}
	const extraPatterns = adapter.getPrivacyExcludePathPatterns?.() ?? [];
	if (extraPatterns.some((pattern) => pattern.test(url.pathname) || pattern.test(url.href))) {
		return true;
	}
	return adapter.isExcluded(url, exclusions);
}

function trackUploadedSnapshotFingerprint(fingerprint: string): void {
	if (
		!uploadedSnapshotFingerprints.has(fingerprint) &&
		uploadedSnapshotFingerprints.size >= MAX_UPLOADED_SNAPSHOT_FINGERPRINTS
	) {
		const oldest = uploadedSnapshotFingerprints.values().next().value;
		if (oldest !== undefined) {
			uploadedSnapshotFingerprints.delete(oldest);
		}
	}
	uploadedSnapshotFingerprints.add(fingerprint);
}

function countSelectorHits(platform: StorePlatform, selectors: unknown): Record<string, number> {
	const counts: Record<string, number> = {};
	const visit = (value: unknown, keyPath: string): void => {
		if (Object.keys(counts).length >= 300) {
			return;
		}
		if (Array.isArray(value)) {
			for (const selector of value) {
				if (typeof selector !== "string" || Object.keys(counts).length >= 300) {
					continue;
				}
				let count = 0;
				try {
					count = document.querySelectorAll(selector).length;
				} catch {
					count = 0;
				}
				counts[`${keyPath}: ${selector}`.slice(0, 300)] = count;
			}
			return;
		}
		if (typeof value !== "object" || value === null) {
			return;
		}
		for (const [key, nestedValue] of Object.entries(value)) {
			visit(nestedValue, keyPath ? `${keyPath}.${key}` : key);
		}
	};
	visit(selectors, platform);
	return counts;
}

function queueRequestedSnapshot(
	requested: RequestedSnapshot,
	harvester: BatchHarvester,
	adapter: PlatformAdapter,
	selectorConfig: unknown,
	selectorVersion: string,
	exclusions: ExclusionsConfig,
): void {
	const currentUrl = new URL(location.href);
	if (
		uploadedSnapshotFingerprints.has(requested.fingerprint) ||
		requested.platform !== adapter.platform ||
		isPrivacyBlocked(currentUrl, adapter, exclusions) ||
		adapter.classifyPage(currentUrl, document) !== "listing" ||
		adapter.normalizeRoutePattern(currentUrl) !== requested.routePattern
	) {
		return;
	}
	trackUploadedSnapshotFingerprint(requested.fingerprint);
	const capture = (): void => {
		try {
			const metrics = harvester.getTelemetryCounts();
			const scoped = captureScopedDomHtml({
				scopeSelectors: adapter.getSnapshotScopeSelectors("listing"),
				missedCardElements: harvester.getFailedCardElements(5),
				piiExcludeSelectors: adapter.getPiiExcludeSelectors(),
				maxBytes: 150 * 1024,
			});
			const payload: SelfHealSnapshotRequest = {
				fingerprint: requested.fingerprint,
				platform: requested.platform,
				routePattern: requested.routePattern,
				selectorVersion,
				metrics,
				selectorHitCounts: countSelectorHits(adapter.platform, selectorConfig),
				missedCardsHtml: scoped.missedCardsHtml,
				domSnippetHtml: scoped.domPrunedHtml,
				truncated: scoped.truncated,
			};
			const parsed = SelfHealSnapshotRequestSchema.safeParse(payload);
			if (parsed.success) {
				void sendRuntimeMessage({ type: "SELF_HEAL_SNAPSHOT", payload: parsed.data }).catch(
					() => undefined,
				);
			}
		} catch {
			return;
		}
	};
	const idleWindow = window as Window & {
		requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
	};
	if (idleWindow.requestIdleCallback) {
		idleWindow.requestIdleCallback(capture, { timeout: 1_000 });
	} else {
		setTimeout(capture, 0);
	}
}

function configureSelectorDebug(
	harvester: BatchHarvester,
	ensureDevHooksLoaded?: () => Promise<MarketplaceDevHooks | null>,
): () => void {
	if (!import.meta.env.DEV) {
		return () => undefined;
	}
	const applyToggle = async (enabled: boolean): Promise<void> => {
		if (enabled && ensureDevHooksLoaded) {
			const hooks = await ensureDevHooksLoaded();
			if (hooks) {
				harvester.setDevDebugOverlayCallbacks({
					onDevDebugOverlayUpdate: hooks.onDebugOverlayUpdate,
					onDevDebugOverlayClear: hooks.onDebugOverlayClear,
				});
			}
		}
		harvester.setSelectorDebugEnabled(enabled);
	};
	void browser.storage.local
		.get(SELECTOR_DEBUG_KEY)
		.then((stored) => applyToggle(stored[SELECTOR_DEBUG_KEY] === true))
		.catch(() => harvester.setSelectorDebugEnabled(false));
	const listener = (
		changes: Record<string, { newValue?: unknown }>,
		areaName: string,
	): void => {
		if (areaName !== "local" || !changes[SELECTOR_DEBUG_KEY]) {
			return;
		}
		void applyToggle(changes[SELECTOR_DEBUG_KEY].newValue === true);
	};
	browser.storage.onChanged.addListener(listener);
	return () => browser.storage.onChanged.removeListener(listener);
}

async function readCachedIntelligence(
	platform: StorePlatform,
	productId: string,
): Promise<ProductIntelligenceResponse | null> {
	if (typeof browser === "undefined" || !browser.storage?.session) {
		return null;
	}
	const key = `daam:intel:${platform}:${productId}`;
	try {
		const cached: unknown = (await browser.storage.session.get(key))[key];
		const now = Date.now();
		if (
			isRecord(cached) &&
			typeof cached.expiresAt === "number" &&
			cached.expiresAt > now &&
			cached.expiresAt <= now + INTELLIGENCE_CACHE_TTL_MS &&
			isProductIntelligenceResponse(cached.data)
		) {
			return cached.data;
		}
	} catch (err) {
		console.debug("[Daam] Session intelligence cache read unavailable", err);
	}
	return null;
}

function cacheIntelligence(
	platform: StorePlatform,
	productId: string,
	data: ProductIntelligenceResponse,
): void {
	if (typeof browser === "undefined" || !browser.storage?.session) {
		return;
	}
	void browser.storage.session
		.set({
			[`daam:intel:${platform}:${productId}`]: {
				data,
				expiresAt: Date.now() + INTELLIGENCE_CACHE_TTL_MS,
			},
		})
		.catch((err) => {
			console.debug("[Daam] Session intelligence cache write unavailable", err);
		});
}

function makeCachedPayload(
	platform: StorePlatform,
	productId: string,
	intelligence: ProductIntelligenceResponse,
): ProductPayload {
	return {
		platform,
		productId,
		title: "Product",
		dealPrice: intelligence.stats.currentPrice,
		currency: "INR",
		inStock: true,
		extractionMethod: "dom_selector",
		timestamp: Date.now(),
	};
}

function createBridgeController(
	adapter: PlatformAdapter,
	options: MarketplaceRuntimeOptions,
	onPdpFromBridge?: (payload: ProductPayload) => void,
): { dispose(): void } {
	if (
		!options.bridgeChannelToken ||
		(!adapter.parseNetworkPayload && !adapter.parseHydrationPayload)
	) {
		return { dispose: () => undefined };
	}

	const scheduler = createExtensionScheduler();
	const handleBridgeEvent = (event: BridgePayloadEvent): void => {
		const priority = event.kind === "hydration" ? "P1" : "P2";
		void scheduler.schedule(priority, () => {
			let result = null;
			if (event.kind === "hydration" && adapter.parseHydrationPayload) {
				result = adapter.parseHydrationPayload(
					event.globalKey ?? "__INITIAL_STATE__",
					event.payload,
					new URL(event.url, location.origin),
				);
			} else if (adapter.parseNetworkPayload) {
				result = adapter.parseNetworkPayload(event);
			}
			if (!result) {
				return;
			}
			if (result.pdp) {
				const pdpWithConfidence: ProductPayload = {
					...result.pdp,
					sourceConfidence:
						result.pdp.sourceConfidence ??
						(result.pdp.extractionMethod === "dom_selector" ? "pdp_dom" : "pdp_json"),
				};
				onPdpFromBridge?.(pdpWithConfidence);
				void sendRuntimeMessage({ type: "INGEST", payload: pdpWithConfidence }).catch(
					() => undefined,
				);
			}
			if (result.items && result.items.length > 0) {
				void sendRuntimeMessage({
					type: "INGEST_BATCH",
					platform: adapter.platform,
					items: result.items.slice(0, 60).map((item) => ({
						...item,
						sourceConfidence: item.sourceConfidence ?? "listing_card",
					})),
				}).catch(() => undefined);
			}
		});
	};

	const bridge = createIsolatedBridge({
		channelToken: options.bridgeChannelToken,
		onPayload: handleBridgeEvent,
	});

	return {
		dispose(): void {
			bridge.dispose();
			scheduler.dispose();
		},
	};
}

export async function startMarketplaceRuntime(
	resolveAdapter: (url: URL) => PlatformAdapter | null,
	options: MarketplaceRuntimeOptions = {},
): Promise<void> {
	let activeCleanup: (() => void) | null = null;
	let tornDown = false;

	const boot = async (): Promise<void> => {
		tornDown = false;
		const initialPageUrl = location.href;
		const parsedInitialUrl = new URL(initialPageUrl);
		const initialAdapter = resolveAdapter(parsedInitialUrl);
		if (!initialAdapter) {
			return;
		}
		if (isPrivacyBlocked(parsedInitialUrl, initialAdapter, bundledExclusions)) {
			return;
		}

		void sendRuntimeMessage({ type: "REFRESH_CONFIG_IF_STALE" }).catch(() => undefined);

		let exclusions: ExclusionsConfig = bundledExclusions;
		let devHooks: MarketplaceDevHooks | null = null;
		let devHooksPromise: Promise<MarketplaceDevHooks | null> | null = null;
		const ensureDevHooksLoaded = async (): Promise<MarketplaceDevHooks | null> => {
			if (!import.meta.env.DEV || !options.loadDevHooks) {
				return null;
			}
			if (!devHooksPromise) {
				devHooksPromise = options
					.loadDevHooks()
					.then((loaded) => {
						devHooks = loaded;
						return loaded;
					})
					.catch(() => null);
			}
			return devHooksPromise;
		};
		if (import.meta.env.DEV && options.loadDevHooks) {
			const debugEnabled = await browser.storage.local
				.get(SELECTOR_DEBUG_KEY)
				.then((stored) => stored[SELECTOR_DEBUG_KEY] === true)
				.catch(() => false);
			if (debugEnabled) {
				devHooks = await ensureDevHooksLoaded();
			}
		}

		const createSnapshotTracker = (selectorConfig: unknown) => {
			if (import.meta.env.DEV && devHooks?.createSnapshotTracker) {
				return devHooks.createSnapshotTracker(selectorConfig, (url) =>
					isPrivacyBlocked(new URL(url), initialAdapter, exclusions),
				);
			}
			return null;
		};

		const createDevHarvesterHooks = (
			snapshotTracker: ReturnType<typeof createSnapshotTracker>,
		) =>
			import.meta.env.DEV && devHooks
				? {
						...(snapshotTracker
							? {
									onDevCardProcessed: (
										card: Element,
										item: ProductIngestItem | null,
										source: "search" | "carousel",
									) => snapshotTracker.recordCard(card, item, source),
									onDevCardError: (
										card: Element,
										source: "search" | "carousel",
										error: unknown,
									) => snapshotTracker.recordCardError(card, source, error),
									onDevExtractionCycleComplete: () =>
										snapshotTracker.completeCardCycle(),
								}
							: {}),
						...(devHooks.onDebugOverlayUpdate
							? { onDevDebugOverlayUpdate: devHooks.onDebugOverlayUpdate }
							: {}),
						...(devHooks.onDebugOverlayClear
							? { onDevDebugOverlayClear: devHooks.onDebugOverlayClear }
							: {}),
					}
				: {};

		const getUrlProductId = (adapter: PlatformAdapter, url: string): string | null => {
			try {
				return adapter.extractProductIdFromUrl(new URL(url));
			} catch {
				return null;
			}
		};

		const initialPageType = initialAdapter.classifyPage(parsedInitialUrl, document);
		if (initialPageType === "excluded") {
			return;
		}

		const loadPlatformSelectorConfig = async (
			platform: StorePlatform,
		): Promise<unknown> => {
			if (options.getSelectorConfig) {
				return options.getSelectorConfig(platform);
			}
			const allSelectors = await loadSelectors();
			return (allSelectors as Record<string, unknown>)[platform];
		};

		if (initialPageType === "listing") {
			if (import.meta.env.DEV) {
				exclusions = await loadExclusions();
				if (isPrivacyBlocked(new URL(location.href), initialAdapter, exclusions)) {
					return;
				}
			}
			const selectorConfig = await loadPlatformSelectorConfig(initialAdapter.platform);
			const selectorVersion = getActiveSelectorVersion();
			const snapshotTracker = createSnapshotTracker(selectorConfig);
			const disposeHotkey =
				import.meta.env.DEV && snapshotTracker && devHooks?.registerHotkey
					? devHooks.registerHotkey(snapshotTracker)
					: () => undefined;

			let chipsDisabled = await isPlatformChipDisabled(initialAdapter.platform);
			const harvester = new BatchHarvester({
				adapter: initialAdapter,
				pageType: "listing",
				chipsDisabled,
				enableCarousels: options.enableCarouselsOnListing?.(parsedInitialUrl) ?? false,
				selectorVersion,
				isExcludedUrl: (url) =>
					isPrivacyBlocked(new URL(url), initialAdapter, exclusions),
				...createDevHarvesterHooks(snapshotTracker),
			});
			harvester.start();
			const onListingPrefsChanged = (
				changes: Record<string, { newValue?: unknown }>,
				areaName: string,
			) => {
				if (areaName !== "local" || !changes[DISABLED_CHIP_PLATFORMS_KEY]) return;
				const nextDisabled = normalizeDisabledPlatforms(
					changes[DISABLED_CHIP_PLATFORMS_KEY].newValue,
				);
				chipsDisabled = nextDisabled.includes(initialAdapter.platform);
				harvester.setChipsDisabled(chipsDisabled);
			};
			browser.storage.onChanged.addListener(onListingPrefsChanged);
			const disposeSelectorDebug = configureSelectorDebug(harvester, ensureDevHooksLoaded);
			const bridgeController = createBridgeController(initialAdapter, options);

			const isListingUrl = (urlString: string): boolean => {
				try {
					const url = new URL(urlString);
					if (isPrivacyBlocked(url, initialAdapter, exclusions)) {
						return false;
					}
					return initialAdapter.classifyPage(url, document) === "listing";
				} catch {
					return false;
				}
			};

			const makeListingDiagnostic = (): PageDiagnostic => ({
				state: "search",
				url: location.href,
				hostname: location.hostname,
				platform: initialAdapter.platform,
				domHints: [`${initialAdapter.platform} listing URL`],
			});

			let diagnostic = makeListingDiagnostic();
			let lastListingUrl = location.href;
			let listingRescanTimer: ReturnType<typeof setTimeout> | null = null;

			const reportListingDiagnostic = (nextDiagnostic: PageDiagnostic): void => {
				void browser.runtime
					.sendMessage({
						type: "REPORT_TAB_DIAGNOSTIC",
						diagnostic: nextDiagnostic,
					})
					.catch(() => undefined);
			};

			reportListingDiagnostic(diagnostic);

			let spaTransitionTimer: ReturnType<typeof setTimeout> | null = null;

			const handleListingNavigation = (): void => {
				if (spaTransitionTimer !== null) {
					clearTimeout(spaTransitionTimer);
				}
				spaTransitionTimer = setTimeout(() => {
					spaTransitionTimer = null;
					const currentUrl = location.href;
					if (currentUrl === lastListingUrl) {
						return;
					}
					lastListingUrl = currentUrl;
					diagnostic = makeListingDiagnostic();
					if (!isListingUrl(currentUrl)) {
						if (listingRescanTimer !== null) {
							clearTimeout(listingRescanTimer);
							listingRescanTimer = null;
						}
						cleanupListing();
						void boot();
						return;
					}
					reportListingDiagnostic(diagnostic);
					if (listingRescanTimer !== null) {
						clearTimeout(listingRescanTimer);
					}
					listingRescanTimer = setTimeout(() => {
						listingRescanTimer = null;
						if (isListingUrl(location.href)) {
							harvester.rescanSearch(true);
						}
					}, 250);
				}, 0);
			};

			const navApi = getNavigationApi();
			navApi?.addEventListener("navigatesuccess", handleListingNavigation);
			navApi?.addEventListener("navigate", handleListingNavigation);
			window.addEventListener("popstate", handleListingNavigation);
			window.addEventListener("hashchange", handleListingNavigation);

			const onMessage = (
				message: unknown,
				_sender: unknown,
				sendResponse: (response?: unknown) => void,
			): boolean => {
				if (!isRecord(message) || typeof message.type !== "string") {
					return false;
				}
				if (message.type === "REQUEST_SCOPED_SNAPSHOT") {
					const requested = RequestedSnapshotSchema.safeParse(message.requestedSnapshot);
					if (requested.success) {
						queueRequestedSnapshot(
							requested.data,
							harvester,
							initialAdapter,
							selectorConfig,
							selectorVersion,
							exclusions,
						);
					}
					return false;
				}
				if (message.type === "READ_PAGE_DIAGNOSTIC") {
					handleListingNavigation();
					if (isListingUrl(location.href)) {
						try {
							sendResponse(diagnostic);
						} catch {
							// Sender popup may already be closed.
						}
					}
					return false;
				}
				if (message.type === "RUN_MANUAL_FETCH") {
					handleListingNavigation();
					if (isListingUrl(location.href)) {
						harvester.rescanSearch(true);
						try {
							sendResponse(diagnostic);
						} catch {
							// Sender popup may already be closed.
						}
					}
					return false;
				}
				return false;
			};
			browser.runtime.onMessage.addListener(onMessage);

			const cleanupListing = (): void => {
				if (tornDown) {
					return;
				}
				tornDown = true;
				if (spaTransitionTimer !== null) {
					clearTimeout(spaTransitionTimer);
					spaTransitionTimer = null;
				}
				if (listingRescanTimer !== null) {
					clearTimeout(listingRescanTimer);
					listingRescanTimer = null;
				}
				navApi?.removeEventListener("navigatesuccess", handleListingNavigation);
				navApi?.removeEventListener("navigate", handleListingNavigation);
				window.removeEventListener("popstate", handleListingNavigation);
				window.removeEventListener("hashchange", handleListingNavigation);
				window.removeEventListener("pagehide", cleanupListing);
				browser.runtime.onMessage.removeListener(onMessage);
				disposeSelectorDebug();
				disposeHotkey();
				snapshotTracker?.dispose();
				bridgeController.dispose();
				harvester.teardown();
			};
			activeCleanup = cleanupListing;
			window.addEventListener("pagehide", cleanupListing);
			return;
		}

		// PDP Mode
		const initialUrlProductId = getUrlProductId(initialAdapter, initialPageUrl);
		const initialRequestId = initialUrlProductId
			? `${crypto.randomUUID()}-url`
			: null;
		const initialCachedPromise = initialUrlProductId
			? readCachedIntelligence(initialAdapter.platform, initialUrlProductId)
			: Promise.resolve(null);
		const initialIntelligencePromise: Promise<unknown> | null =
			initialUrlProductId && initialRequestId
				? initialCachedPromise
						.then(() =>
							sendRuntimeMessage<unknown>({
								type: "FETCH_PRODUCT_INTELLIGENCE",
								platform: initialAdapter.platform,
								productId: initialUrlProductId,
								requestId: initialRequestId,
							}),
						)
						.catch(() => null)
				: null;

		const selectorConfigPromise = loadPlatformSelectorConfig(initialAdapter.platform);
		exclusions = await loadExclusions();
		if (isPrivacyBlocked(new URL(location.href), initialAdapter, exclusions)) {
			return;
		}
		const selectorConfig = await selectorConfigPromise;
		const selectorVersion = getActiveSelectorVersion();
		const snapshotTracker = createSnapshotTracker(selectorConfig);
		const disposePdpHotkey =
			import.meta.env.DEV && snapshotTracker && devHooks?.registerHotkey
				? devHooks.registerHotkey(snapshotTracker)
				: () => undefined;

		const initialWatchSelectors = initialAdapter.getPdpWatchRootSelectors?.() ?? [];
		const initialMainProductId =
			initialUrlProductId ??
			document.querySelector<HTMLInputElement>("input#ASIN, input[name='ASIN']")?.value ??
			null;

		let pdpAbortController = new AbortController();
		let chipsDisabled = await isPlatformChipDisabled(initialAdapter.platform);
		const carouselHarvester = new BatchHarvester({
			adapter: initialAdapter,
			pageType: "pdp",
			chipsDisabled,
			enableCarousels: true,
			mainProductId: initialMainProductId,
			selectorVersion,
			isExcludedUrl: (url) =>
				isPrivacyBlocked(new URL(url), initialAdapter, exclusions),
			...createDevHarvesterHooks(snapshotTracker),
		});
		const disposePdpSelectorDebug = configureSelectorDebug(
			carouselHarvester,
			ensureDevHooksLoaded,
		);
		const bridgeController = createBridgeController(initialAdapter, options);

		let chip: Chip | null = null;
		let chipHost: HTMLElement | null = null;
		let retryCurrent = () => undefined;
		let requestSequence = 0;
		let activeRequestId: string | null = initialRequestId;
		let initialRequestClaimed = false;
		let currentState: ChipState | null = null;
		let lastFingerprint: string | null = null;
		let mountFailureLogged = false;
		let hydrationRetryAttemptedUrl: string | null = null;
		let hydrationRetryUrl: string | null = null;
		let hydrationRetryTimer: ReturnType<typeof setTimeout> | null = null;
		let hydrationRetryPoll: ReturnType<typeof setInterval> | null = null;
		let finishHydrationRetry: ((shouldRetry: boolean) => void) | null = null;

		const cancelHydrationRetry = (): void => {
			finishHydrationRetry?.(false);
		};

		const waitForHydrationRetry = (url: string): Promise<boolean> =>
			new Promise((resolve) => {
				hydrationRetryUrl = url;
				const finish = (shouldRetry: boolean): void => {
					if (finishHydrationRetry !== finish) {
						return;
					}
					if (hydrationRetryTimer !== null) {
						clearTimeout(hydrationRetryTimer);
						hydrationRetryTimer = null;
					}
					if (hydrationRetryPoll !== null) {
						clearInterval(hydrationRetryPoll);
						hydrationRetryPoll = null;
					}
					hydrationRetryUrl = null;
					finishHydrationRetry = null;
					resolve(shouldRetry);
				};
				finishHydrationRetry = finish;
				hydrationRetryTimer = setTimeout(() => finish(location.href === url), 1_500);
				hydrationRetryPoll = setInterval(() => {
					if (location.href !== url) {
						finish(false);
					}
				}, 100);
			});

		const makeContext = (
			productId: string | null,
			extractedPayload: ProductPayload | null = null,
		): ChipContext & { extractedPayload: ProductPayload | null } => ({
			platform: initialAdapter.platform,
			productId,
			extractedPayload,
			pageUrl: location.href,
			errorCode: "UNKNOWN",
			selectorVersion,
		});

		const inspectPage = async (): Promise<PdpInspectionResult> => {
			try {
				let inspection: PdpInspectionResult;
				if (initialAdapter.inspectPdp) {
					inspection = await initialAdapter.inspectPdp(document);
				} else {
					const payload = await initialAdapter.extractPdp(document);
					inspection = payload
						? { status: "ready", payload }
						: {
								status: "unavailable",
								productId: getUrlProductId(initialAdapter, location.href),
								reason: "Product details could not be extracted.",
								errorCode: "PRODUCT_UNAVAILABLE",
							};
				}
				if (import.meta.env.DEV && snapshotTracker) {
					snapshotTracker.recordPdpResult(inspection);
				}
				return inspection;
			} catch (error) {
				if (import.meta.env.DEV && snapshotTracker) {
					snapshotTracker.recordPdpError(error);
				}
				throw error;
			}
		};

		const setState = (state: ChipState) => {
			currentState = state;
			chip?.setState(state);
		};

		const setError = (
			productId: string | null,
			errorCode: string,
			reason: string,
			payload: ProductPayload | null = null,
		) => {
			setState({
				status: "error",
				context: makeContext(productId, payload),
				errorCode,
				reason,
			});
		};

		const renderIntelligence = (
			payload: ProductPayload,
			intelligence: ProductIntelligenceResponse,
		): void => {
			const validPoints = intelligence.history.filter(
				(point) => Number.isFinite(point.effectivePrice) && point.effectivePrice > 0,
			);
			if (validPoints.length >= 2) {
				setState({
					status: "ready",
					context: makeContext(payload.productId, payload),
					payload,
					intelligence,
				});
			} else {
				setState({
					status: "tracking",
					context: makeContext(payload.productId, payload),
					payload,
				});
			}
		};

		if (initialUrlProductId && initialRequestId && initialIntelligencePromise) {
			void initialCachedPromise.then((cached) => {
				if (
					cached &&
					location.href === initialPageUrl &&
					activeRequestId === initialRequestId
				) {
					renderIntelligence(
						makeCachedPayload(initialAdapter.platform, initialUrlProductId, cached),
						cached,
					);
				}
			});
			void initialIntelligencePromise.then((result) => {
				if (
					isProductIntelligenceResponse(result) &&
					location.href === initialPageUrl &&
					activeRequestId === initialRequestId
				) {
					renderIntelligence(
						makeCachedPayload(initialAdapter.platform, initialUrlProductId, result),
						result,
					);
					cacheIntelligence(initialAdapter.platform, initialUrlProductId, result);
				}
			});
		}

		currentState = {
			status: "loading",
			context: makeContext(initialUrlProductId),
		};

		const classifyPageDiagnostic = async (): Promise<PageDiagnostic> => {
			const currentUrl = new URL(location.href);
			if (isPrivacyBlocked(currentUrl, initialAdapter, exclusions)) {
				return {
					state: "excluded",
					url: location.href,
					hostname: location.hostname,
					domHints: [],
				};
			}
			const inspection = await inspectPage();
			if (inspection.status === "ready") {
				return {
					state: "product_ok",
					url: location.href,
					hostname: location.hostname,
					platform: initialAdapter.platform,
					asin: inspection.payload.productId,
					domHints: ["price extracted"],
				};
			}
			const domHints = initialWatchSelectors.filter((selector) => {
				try {
					return Boolean(document.querySelector(selector));
				} catch {
					return false;
				}
			});
			const productSignal =
				domHints.length > 0 ||
				initialAdapter.classifyPage(currentUrl, document) === "pdp";
			return {
				state: productSignal ? "product_failed" : "unsure",
				url: location.href,
				hostname: location.hostname,
				platform: initialAdapter.platform,
				...(inspection.productId ? { asin: inspection.productId } : {}),
				failureReason: inspection.reason,
				domHints,
			};
		};

		const anchorSelectors = initialAdapter.getPdpChipAnchorSelectors?.() ?? [];
		const findAnchor = (): Element | null => {
			for (const selector of anchorSelectors) {
				try {
					const anchor = document.querySelector(selector);
					if (anchor) {
						return anchor;
					}
				} catch {
					continue;
				}
			}
			return null;
		};

		const waitForAnchor = (): Promise<Element | null> =>
			new Promise((resolve) => {
				const immediate = findAnchor();
				if (immediate) {
					resolve(immediate);
					return;
				}
				const root = document.documentElement;
				if (!root) {
					resolve(null);
					return;
				}
				const observer = new MutationObserver(() => {
					const anchor = findAnchor();
					if (anchor) {
						clearTimeout(timeout);
						observer.disconnect();
						resolve(anchor);
					}
				});
				const timeout = setTimeout(() => {
					observer.disconnect();
					resolve(findAnchor());
				}, ANCHOR_TIMEOUT_MS);
				observer.observe(root, { childList: true, subtree: true });
			});

		const cancelPreviousRequest = (requestId: string | null) => {
			if (requestId) {
				void browser.runtime
					.sendMessage({
						type: "CANCEL_PRODUCT_INTELLIGENCE",
						requestId,
					})
					.catch(() => undefined);
			}
		};

		const hasWatchRootSignal = (): boolean => {
			if (initialWatchSelectors.length === 0) {
				return false;
			}
			return initialWatchSelectors.some((selector) => {
				try {
					return Boolean(document.querySelector(selector));
				} catch {
					return false;
				}
			});
		};

		let lastReportedDiagnosticUrl: string | null = null;

		const reportPdpDiagnosticOnce = (pageUrl: string): void => {
			if (lastReportedDiagnosticUrl === pageUrl || location.href !== pageUrl) {
				return;
			}
			lastReportedDiagnosticUrl = pageUrl;
			void browser.runtime
				.sendMessage({
					type: "REPORT_TAB_DIAGNOSTIC",
					diagnostic: classifyPageDiagnostic(),
				})
				.catch(() => undefined);
		};

		const runExtraction = async (force = false): Promise<void> => {
			const pageUrl = location.href;
			try {
				await runExtractionForUrl(pageUrl, force);
			} finally {
				reportPdpDiagnosticOnce(pageUrl);
			}
		};

		const runExtractionForUrl = async (pageUrl: string, force = false): Promise<void> => {
			const urlProductId = getUrlProductId(initialAdapter, pageUrl);
			const earlyCachedPromise =
				urlProductId === initialUrlProductId
					? initialCachedPromise
					: urlProductId
						? readCachedIntelligence(initialAdapter.platform, urlProductId)
						: Promise.resolve(null);

			if (urlProductId && urlProductId === initialUrlProductId && initialRequestId) {
				void earlyCachedPromise.then((cached) => {
					if (
						cached &&
						location.href === pageUrl &&
						activeRequestId === initialRequestId
					) {
						renderIntelligence(
							makeCachedPayload(initialAdapter.platform, urlProductId, cached),
							cached,
						);
					}
				});
			}

			if (hydrationRetryAttemptedUrl !== pageUrl) {
				hydrationRetryAttemptedUrl = null;
			}

			let inspection = await inspectPage();
			if (location.href !== pageUrl) {
				return;
			}
			if (inspection.status === "unavailable" && hasWatchRootSignal()) {
				if (hydrationRetryUrl === pageUrl) {
					return;
				}
				if (hydrationRetryAttemptedUrl !== pageUrl) {
					hydrationRetryAttemptedUrl = pageUrl;
					if (!(await waitForHydrationRetry(pageUrl))) {
						return;
					}
					inspection = await inspectPage();
					if (location.href !== pageUrl) {
						return;
					}
				}
			}
			if (inspection.status === "ready" && hydrationRetryUrl === pageUrl) {
				cancelHydrationRetry();
			}
			if (inspection.status === "ready") {
				carouselHarvester.seedMainProductId(inspection.payload.productId);
				if (chipHost && !initialAdapter.platform.startsWith("amazon")) {
					const pdpPriceAnchor = document.querySelector('[data-daam-pdp-price="1"]');
					if (pdpPriceAnchor) {
						mountChipHost(pdpPriceAnchor, chipHost, initialAdapter.platform);
					}
				}
			}

			const fingerprint =
				inspection.status === "ready"
					? `${inspection.payload.productId}:${inspection.payload.sellerId}:${inspection.payload.dealPrice}:${inspection.payload.inStock}`
					: `${inspection.status}:${inspection.productId}:${inspection.errorCode}`;
			if (!force && fingerprint === lastFingerprint) {
				return;
			}

			const useInitialRequest =
				Boolean(initialRequestId) &&
				urlProductId === initialUrlProductId &&
				!initialRequestClaimed;
			const requestId = useInitialRequest
				? initialRequestId!
				: `${crypto.randomUUID()}-${++requestSequence}`;
			if (activeRequestId !== requestId) {
				cancelPreviousRequest(activeRequestId);
			}
			activeRequestId = requestId;
			initialRequestClaimed ||= useInitialRequest;
			lastFingerprint = fingerprint;

			const productId =
				urlProductId ??
				(inspection.status === "ready"
					? inspection.payload.productId
					: inspection.productId);
			const cachedPromise =
				productId === initialUrlProductId
					? earlyCachedPromise
					: productId
						? readCachedIntelligence(initialAdapter.platform, productId)
						: Promise.resolve(null);
			const intelligencePromise: Promise<unknown> | null = useInitialRequest
				? initialIntelligencePromise
				: productId
					? cachedPromise
							.then(() =>
								sendRuntimeMessage<unknown>({
									type: "FETCH_PRODUCT_INTELLIGENCE",
									platform: initialAdapter.platform,
									productId,
									requestId,
								}),
							)
							.catch(() => null)
					: null;

			if (inspection.status === "unavailable") {
				setState({
					status: "loading",
					context: makeContext(productId),
				});
				const cachedIntelligence = await cachedPromise;
				if (activeRequestId !== requestId || location.href !== pageUrl) {
					return;
				}
				if (cachedIntelligence && productId) {
					renderIntelligence(
						makeCachedPayload(initialAdapter.platform, productId, cachedIntelligence),
						cachedIntelligence,
					);
				}
				const result = await intelligencePromise;
				if (activeRequestId !== requestId || location.href !== pageUrl) {
					return;
				}
				if (isProductIntelligenceResponse(result) && productId) {
					const payload = makeCachedPayload(
						initialAdapter.platform,
						productId,
						result,
					);
					renderIntelligence(payload, result);
					cacheIntelligence(initialAdapter.platform, productId, result);
					return;
				}
				if (cachedIntelligence) {
					return;
				}
				setState({
					status: "unavailable",
					context: {
						...makeContext(productId),
						errorCode: inspection.errorCode,
					},
					reason: inspection.reason,
					errorCode: inspection.errorCode,
				});
				return;
			}

			const payload: ProductPayload = {
				...inspection.payload,
				sourceConfidence:
					inspection.payload.sourceConfidence ??
					(inspection.payload.extractionMethod === "dom_selector"
						? "pdp_dom"
						: "pdp_json"),
			};
			const ingestionPromise = sendRuntimeMessage<unknown>({
				type: "INGEST",
				payload,
			})
				.then((response) => ({
					success: isRecord(response) && response.success === true,
					response,
				}))
				.catch(() => ({ success: false, response: null }));

			if (!intelligencePromise && productId !== payload.productId) {
				setState({
					status: "loading",
					context: makeContext(payload.productId, payload),
				});
			}
			const cachedIntelligence = await cachedPromise;
			if (activeRequestId !== requestId || location.href !== pageUrl) {
				return;
			}
			if (cachedIntelligence) {
				renderIntelligence(payload, cachedIntelligence);
			} else {
				setState({
					status: "loading",
					context: makeContext(payload.productId, payload),
				});
			}
			const result = await intelligencePromise;
			if (activeRequestId !== requestId || location.href !== pageUrl) {
				return;
			}
			if (isProductIntelligenceResponse(result)) {
				renderIntelligence(payload, result);
				cacheIntelligence(
					initialAdapter.platform,
					productId ?? payload.productId,
					result,
				);
				void ingestionPromise.then(async (ingestion) => {
					if (
						!ingestion.success ||
						payload.dealPrice === result.stats.currentPrice ||
						activeRequestId !== requestId ||
						location.href !== pageUrl
					) {
						return;
					}
					const refreshed = await sendRuntimeMessage<unknown>({
						type: "FETCH_PRODUCT_INTELLIGENCE",
						platform: initialAdapter.platform,
						productId: payload.productId,
						requestId: `${crypto.randomUUID()}-refresh`,
					}).catch(() => null);
					if (
						isProductIntelligenceResponse(refreshed) &&
						activeRequestId === requestId &&
						location.href === pageUrl
					) {
						renderIntelligence(payload, refreshed);
						cacheIntelligence(
							initialAdapter.platform,
							productId ?? payload.productId,
							refreshed,
						);
					}
				});
				return;
			}
			if (cachedIntelligence) {
				return;
			}
			if (result === null) {
				const ingestion = await ingestionPromise;
				if (activeRequestId !== requestId || location.href !== pageUrl) {
					return;
				}
				if (ingestion.success) {
					setState({
						status: "tracking",
						context: makeContext(payload.productId, payload),
						payload,
					});
					return;
				}
				setError(
					payload.productId,
					"INGEST_FAILED",
					"The product data could not be sent to Daam.",
					payload,
				);
				return;
			}
			const reason =
				isRecord(result) && typeof result.reason === "string"
					? result.reason
					: "Price history could not be fetched.";
			const errorCode =
				isRecord(result) && typeof result.errorCode === "string"
					? result.errorCode
					: "PRODUCT_FETCH_FAILED";
			setError(payload.productId, errorCode, reason, payload);
		};

		retryCurrent = () => {
			void runExtraction(true);
		};

		const onPdpMessage = (
			message: unknown,
			_sender: unknown,
			sendResponse: (response?: unknown) => void,
		): boolean => {
			if (!isRecord(message) || typeof message.type !== "string") {
				return false;
			}
			if (message.type === "READ_PAGE_DIAGNOSTIC") {
				try {
					sendResponse(classifyPageDiagnostic());
				} catch {
					// Sender popup may already be closed.
				}
				return false;
			}
			if (message.type === "RUN_MANUAL_FETCH") {
				void runExtraction(true)
					.then(() => classifyPageDiagnostic())
					.then(
						(diag) => {
							try {
								sendResponse(diag);
							} catch {
								// Sender popup may already be closed.
							}
						},
						() => {
							try {
								sendResponse(classifyPageDiagnostic());
							} catch {
								// Sender popup may already be closed.
							}
						},
					);
				return true;
			}
			return false;
		};
		browser.runtime.onMessage.addListener(onPdpMessage);

		const anchor = chipsDisabled ? null : await waitForAnchor();
		if (!chipsDisabled && !anchor) {
			logger.chipMountFailed();
			mountFailureLogged = true;
			return;
		}

		if (!chipsDisabled && anchor) {
			let host = document.getElementById(CHIP_HOST_ID);
			if (!host) {
				host = document.createElement("div");
				host.id = CHIP_HOST_ID;
				host.dataset.daamUi = "true";
				host.style.cssText = "display:block;width:fit-content;margin:6px 0;";
				mountChipHost(anchor, host, initialAdapter.platform);
			}
			host.dataset.daamUi = "true";
			host.style.display = "block";
			chipHost = host;
			const shadowRoot = host.shadowRoot ?? host.attachShadow({ mode: "open" });
			chip = new Chip(
				shadowRoot,
				currentState ?? { status: "loading", context: makeContext(initialUrlProductId) },
				() => retryCurrent(),
			);
		}

		const onPdpPrefsChanged = (
			changes: Record<string, { newValue?: unknown }>,
			areaName: string,
		) => {
			if (areaName !== "local" || !changes[DISABLED_CHIP_PLATFORMS_KEY]) return;
			const nextDisabled = normalizeDisabledPlatforms(
				changes[DISABLED_CHIP_PLATFORMS_KEY].newValue,
			);
			const nowDisabled = nextDisabled.includes(initialAdapter.platform);
			carouselHarvester.setChipsDisabled(nowDisabled);
			if (nowDisabled && chipHost) {
				chipHost.remove();
				chipHost = null;
				chip = null;
			}
		};
		browser.storage.onChanged.addListener(onPdpPrefsChanged);

		void waitForPageQuiet(DEFAULT_PAGE_QUIET_GRACE_MS, pdpAbortController.signal).then(() => {
			if (pdpAbortController.signal.aborted) {
				return;
			}
			carouselHarvester.start();
			void runExtraction(true);
		});

		let lastPdpUrl = location.href;
		let pdpNavTimer: ReturnType<typeof setTimeout> | null = null;
		const handlePdpNavigation = (): void => {
			if (pdpNavTimer !== null) {
				clearTimeout(pdpNavTimer);
			}
			pdpNavTimer = setTimeout(() => {
				pdpNavTimer = null;
				const currentUrl = location.href;
				if (currentUrl === lastPdpUrl) {
					return;
				}
				lastPdpUrl = currentUrl;
				try {
					const parsedCurrent = new URL(currentUrl);
					const nextAdapter = resolveAdapter(parsedCurrent);
					if (
						!nextAdapter ||
						isPrivacyBlocked(parsedCurrent, nextAdapter, exclusions) ||
						nextAdapter.classifyPage(parsedCurrent, document) !== "pdp"
					) {
						cleanupPdp();
						void boot();
						return;
					}
				} catch {
					cleanupPdp();
					return;
				}
				cancelHydrationRetry();
				pdpAbortController.abort();
				pdpAbortController = new AbortController();
				void runExtraction(true);
			}, 0);
		};

		const pageObserver = watchForChanges(() => {
			if (location.href !== lastPdpUrl) {
				handlePdpNavigation();
				return;
			}
			if (chipHost && !chipHost.isConnected) {
				void waitForAnchor().then((nextAnchor) => {
					if (!nextAnchor || !chipHost) {
						if (!mountFailureLogged) {
							logger.chipMountFailed();
							mountFailureLogged = true;
						}
						return;
					}
					mountChipHost(nextAnchor, chipHost, initialAdapter.platform);
					void runExtraction();
				});
				return;
			}
			void runExtraction();
		});

		const handleDocumentChange = (event: Event): void => {
			const target = event.target;
			if (
				target instanceof Element &&
				target.closest("#nav-search, #twotabsearchtextbox, [data-daam-ui='true']")
			) {
				return;
			}
			void runExtraction(false);
		};

		const navApi = getNavigationApi();
		const cleanupPdp = (): void => {
			if (tornDown) {
				return;
			}
			tornDown = true;
			if (pdpNavTimer !== null) {
				clearTimeout(pdpNavTimer);
				pdpNavTimer = null;
			}
			cancelHydrationRetry();
			pdpAbortController.abort();
			pageObserver.disconnect();
			navApi?.removeEventListener("navigatesuccess", handlePdpNavigation);
			navApi?.removeEventListener("navigate", handlePdpNavigation);
			window.removeEventListener("popstate", handlePdpNavigation);
			window.removeEventListener("hashchange", handlePdpNavigation);
			window.removeEventListener("pagehide", cleanupPdp);
			document.removeEventListener("change", handleDocumentChange, true);
			browser.runtime.onMessage.removeListener(onPdpMessage);
			disposePdpSelectorDebug();
			disposePdpHotkey();
			snapshotTracker?.dispose();
			bridgeController.dispose();
			chip?.destroy();
			chip = null;
			chipHost?.remove();
			chipHost = null;
			carouselHarvester.teardown();
		};
		activeCleanup = cleanupPdp;
		navApi?.addEventListener("navigatesuccess", handlePdpNavigation);
		navApi?.addEventListener("navigate", handlePdpNavigation);
		window.addEventListener("popstate", handlePdpNavigation);
		window.addEventListener("hashchange", handlePdpNavigation);
		window.addEventListener("pagehide", cleanupPdp);
		document.addEventListener("change", handleDocumentChange, true);
	};

	const handlePageShow = (event: PageTransitionEvent): void => {
		if (event.persisted && tornDown) {
			activeCleanup?.();
			void boot();
		}
	};
	window.addEventListener("pageshow", handlePageShow);

	await boot();
}
