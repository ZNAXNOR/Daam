import type { ProductIntelligenceResponse, ProductPayload } from "@daam/contracts";
import { isProductIntelligenceResponse } from "@daam/contracts";
import bundledExclusions from "../src/config/exclusions.json";
import { isExcludedUrl, loadExclusions } from "../src/config/exclusionLoader";
import { loadSelectors } from "../src/config/selectorLoader";
import { inspectAmazonPage } from "../src/extractors/amazon";
import { BatchHarvester } from "../src/harvesting/batchHarvester";
import {
	isAmazonDiscoveryPage,
	isAmazonListingPage,
	type PageDiagnostic,
} from "../src/diagnostics";
import { Chip, type ChipContext, type ChipState } from "../src/ui/components/Chip";
import { logger } from "../src/logger";
import { watchForChanges } from "../src/utils/observer";
import { sendRuntimeMessage } from "../src/utils/messaging";

const CHIP_HOST_ID = "daam-chip-host";
const SELECTOR_VERSION = "bundled-v1";
const PRIMARY_ANCHOR = "#corePriceDisplay_desktop_feature_div";
const FALLBACK_ANCHORS = ["#corePrice_feature_div", "#apex_desktop", "#title"];
const ANCHOR_TIMEOUT_MS = 4_000;
const INTELLIGENCE_CACHE_TTL_MS = 15 * 60 * 1000;
const SELECTOR_DEBUG_KEY = "daam_selector_debug_enabled";

async function configureSelectorDebug(harvester: BatchHarvester): Promise<void> {
	if (!import.meta.env.DEV) {
		return;
	}
	try {
		const stored = await browser.storage.local.get(SELECTOR_DEBUG_KEY);
		harvester.setSelectorDebugEnabled(stored[SELECTOR_DEBUG_KEY] === true);
	} catch {
		harvester.setSelectorDebugEnabled(false);
	}
	browser.storage.onChanged.addListener((changes, areaName) => {
		if (areaName !== "local" || !changes[SELECTOR_DEBUG_KEY]) {
			return;
		}
		harvester.setSelectorDebugEnabled(changes[SELECTOR_DEBUG_KEY].newValue === true);
	});
}

function getUrlAsin(url: string): string | null {
	const parsed = new URL(url);
	const pathAsin = parsed.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i)?.[1];
	const linkedAsin = /^\/l(?:\/|$)/i.test(parsed.pathname)
		? (parsed.searchParams.get("asin") ?? parsed.searchParams.get("pd_rd_i"))
		: null;
	const productId = pathAsin ?? linkedAsin;
	return productId && /^[A-Z0-9]{10}$/i.test(productId) ? productId.toUpperCase() : null;
}

async function readCachedIntelligence(
	productId: string,
): Promise<ProductIntelligenceResponse | null> {
	const key = `daam:intel:amazon_in:${productId}`;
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
	} catch {
		logger.dataFetchFailed();
	}
	return null;
}

function cacheIntelligence(productId: string, data: ProductIntelligenceResponse): void {
	void browser.storage.session
		.set({
			[`daam:intel:amazon_in:${productId}`]: {
				data,
				expiresAt: Date.now() + INTELLIGENCE_CACHE_TTL_MS,
			},
		})
		.catch(() => logger.dataFetchFailed());
}

function makeCachedPayload(
	productId: string,
	intelligence: ProductIntelligenceResponse,
): ProductPayload {
	return {
		platform: "amazon_in",
		productId,
		title: "Amazon product",
		dealPrice: intelligence.stats.currentPrice,
		currency: "INR",
		inStock: true,
		extractionMethod: "dom_selector",
		timestamp: Date.now(),
	};
}

export default defineContentScript({
	matches: ["*://*.amazon.in/*"],
	async main() {
		const initialPageUrl = location.href;
		if (isExcludedUrl(initialPageUrl, bundledExclusions)) {
			return;
		}
		let exclusions: typeof bundledExclusions = bundledExclusions;
		let devSnapshotModule: typeof import("../src/utils/devSnapshot") | null = null;
		const createSnapshotTracker = (
			amazonSelectors: Awaited<ReturnType<typeof loadSelectors>>["amazon_in"],
		) => {
			if (import.meta.env.DEV && devSnapshotModule) {
				return new devSnapshotModule.DevSnapshotTracker(amazonSelectors, (url) =>
					isExcludedUrl(url, exclusions),
				);
			}
			return null;
		};
		const createDevHarvesterHooks = (
			snapshotTracker: ReturnType<typeof createSnapshotTracker>,
		) =>
			import.meta.env.DEV && snapshotTracker
				? {
						onDevCardProcessed: (
							card: Element,
							item: import("@daam/contracts").ProductIngestItem | null,
							source: "search" | "carousel",
						) => snapshotTracker.recordCard(card, item, source),
						onDevCardError: (
							card: Element,
							source: "search" | "carousel",
							error: unknown,
						) => snapshotTracker.recordCardError(card, source, error),
						onDevExtractionCycleComplete: () => snapshotTracker.completeCardCycle(),
					}
				: {};
		const parsedInitialUrl = new URL(initialPageUrl);
		const isBestsellerPage = /^\/gp\/bestsellers(?:\/|$)/i.test(parsedInitialUrl.pathname);
		const initialUrlAsin = getUrlAsin(initialPageUrl);
		const isPdpUrl = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i.test(
			parsedInitialUrl.pathname,
		);
		const isLinkedPdp =
			/^\/l(?:\/|$)/i.test(parsedInitialUrl.pathname) && initialUrlAsin !== null;
		const hasPdpDomSignal = Boolean(document.querySelector("#dp-container, input#ASIN"));
		const isPdpPage =
			isPdpUrl ||
			isLinkedPdp ||
			(hasPdpDomSignal &&
				(!isAmazonListingPage(parsedInitialUrl) ||
					/^\/l(?:\/|$)/i.test(parsedInitialUrl.pathname)));
		if (!isPdpPage) {
			if (import.meta.env.DEV) {
				exclusions = await loadExclusions();
				if (isExcludedUrl(location.href, exclusions)) {
					return;
				}
				devSnapshotModule = await import("../src/utils/devSnapshot");
			}
			const selectors = (await loadSelectors()).amazon_in;
			const snapshotTracker = createSnapshotTracker(selectors);
			if (import.meta.env.DEV && snapshotTracker && devSnapshotModule) {
				devSnapshotModule.registerManualCaptureHotkey(snapshotTracker);
			}
			const harvester = new BatchHarvester({
				pageType: "listing",
				searchSelectors: selectors.search,
				carouselSelectors: isBestsellerPage ? selectors.carousel : undefined,
				...createDevHarvesterHooks(snapshotTracker),
			});
			harvester.start();
			void configureSelectorDebug(harvester);
			window.addEventListener("pagehide", () => harvester.teardown(), { once: true });
			const makeSearchDiagnostic = (): PageDiagnostic => ({
				state: "search",
				url: location.href,
				hostname: location.hostname,
				platform: "amazon_in",
				domHints: ["Amazon listing URL"],
			});
			let diagnostic = makeSearchDiagnostic();
			let lastSearchUrl = location.href;
			let searchRescanTimer: ReturnType<typeof setTimeout> | null = null;
			const handleSearchNavigation = (): void => {
				const currentUrl = location.href;
				if (currentUrl === lastSearchUrl) {
					return;
				}
				lastSearchUrl = currentUrl;
				diagnostic = makeSearchDiagnostic();
				if (!isAmazonListingUrl(currentUrl)) {
					if (searchRescanTimer !== null) {
						clearTimeout(searchRescanTimer);
						searchRescanTimer = null;
					}
					return;
				}

				if (searchRescanTimer !== null) {
					clearTimeout(searchRescanTimer);
				}
				searchRescanTimer = setTimeout(() => {
					searchRescanTimer = null;
					if (isAmazonListingUrl(location.href)) {
						harvester.rescanSearch(true);
					}
				}, 250);
			};
			window.addEventListener("popstate", handleSearchNavigation);
			window.addEventListener("hashchange", handleSearchNavigation);
			browser.runtime.onMessage.addListener((message: unknown) => {
				if (!isRecord(message) || typeof message.type !== "string") {
					return;
				}
				if (message.type === "READ_PAGE_DIAGNOSTIC" && isAmazonListingUrl(location.href)) {
					return diagnostic;
				}
				if (message.type === "RUN_MANUAL_FETCH" && isAmazonListingUrl(location.href)) {
					harvester.rescanSearch(true);
					return diagnostic;
				}
			});
			return;
		}
		const initialRequestId = initialUrlAsin ? `${crypto.randomUUID()}-url` : null;
		const initialCachedPromise = initialUrlAsin
			? readCachedIntelligence(initialUrlAsin)
			: Promise.resolve(null);
		const initialIntelligencePromise: Promise<unknown> | null =
			initialUrlAsin && initialRequestId
				? initialCachedPromise
						.then(() =>
							sendRuntimeMessage<unknown>({
								type: "FETCH_PRODUCT_INTELLIGENCE",
								platform: "amazon_in",
								productId: initialUrlAsin,
								requestId: initialRequestId,
							}),
						)
						.catch(() => null)
				: null;
		const selectorsPromise = loadSelectors();
		exclusions = await loadExclusions();
		if (isExcludedUrl(location.href, exclusions)) {
			return;
		}
		if (import.meta.env.DEV) {
			devSnapshotModule = await import("../src/utils/devSnapshot");
		}
		const selectors = (await selectorsPromise).amazon_in;
		const snapshotTracker = createSnapshotTracker(selectors);
		if (import.meta.env.DEV && snapshotTracker && devSnapshotModule) {
			devSnapshotModule.registerManualCaptureHotkey(snapshotTracker);
		}

		const initialMainProductId =
			initialUrlAsin ??
			document.querySelector<HTMLInputElement>("input#ASIN, input[name='ASIN']")?.value ??
			null;
		const carouselHarvester = new BatchHarvester({
			pageType: "pdp",
			carouselSelectors: selectors.carousel,
			mainProductId: initialMainProductId,
			...createDevHarvesterHooks(snapshotTracker),
		});
		carouselHarvester.start();
		void configureSelectorDebug(carouselHarvester);
		window.addEventListener("pagehide", () => carouselHarvester.teardown(), { once: true });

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
			platform: "amazon_in",
			productId,
			extractedPayload,
			pageUrl: location.href,
			errorCode: "UNKNOWN",
			selectorVersion: SELECTOR_VERSION,
		});
		const inspectPage = async () => {
			try {
				const inspection = await inspectAmazonPage(selectors);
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

		if (initialUrlAsin && initialRequestId && initialIntelligencePromise) {
			void initialCachedPromise.then((cached) => {
				if (
					cached &&
					location.href === initialPageUrl &&
					activeRequestId === initialRequestId
				) {
					renderIntelligence(makeCachedPayload(initialUrlAsin, cached), cached);
				}
			});
			void initialIntelligencePromise.then((result) => {
				if (
					isProductIntelligenceResponse(result) &&
					location.href === initialPageUrl &&
					activeRequestId === initialRequestId
				) {
					renderIntelligence(makeCachedPayload(initialUrlAsin, result), result);
					cacheIntelligence(initialUrlAsin, result);
				}
			});
		}

		currentState = {
			status: "loading",
			context: makeContext(initialUrlAsin),
		};

		const classifyPage = async (): Promise<PageDiagnostic> => {
			if (isExcludedUrl(location.href, exclusions)) {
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
					platform: "amazon_in",
					asin: inspection.payload.productId,
					domHints: ["price extracted"],
				};
			}

			const domHints = ["#dp-container", "input#ASIN", "URL /dp/", "URL /gp/product/"].filter(
				(hint) => {
					switch (hint) {
						case "#dp-container":
						case "input#ASIN":
							return Boolean(document.querySelector(hint));
						case "URL /dp/":
							return /\/dp(?:\/|$)/i.test(location.pathname);
						default:
							return /\/gp\/product(?:\/|$)/i.test(location.pathname);
					}
				},
			);
			const productSignal = domHints.length > 0;
			return {
				state: productSignal ? "product_failed" : "unsure",
				url: location.href,
				hostname: location.hostname,
				platform: "amazon_in",
				...(inspection.productId ? { asin: inspection.productId } : {}),
				failureReason: inspection.reason,
				domHints,
			};
		};

		const findAnchor = (): Element | null => {
			for (const selector of [PRIMARY_ANCHOR, ...FALLBACK_ANCHORS]) {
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

		const runExtraction = async (force = false): Promise<void> => {
			const pageUrl = location.href;
			const urlAsin = getUrlAsin(pageUrl);
			const earlyCachedPromise =
				urlAsin === initialUrlAsin
					? initialCachedPromise
					: urlAsin
						? readCachedIntelligence(urlAsin)
						: Promise.resolve(null);
			if (urlAsin && urlAsin === initialUrlAsin && initialRequestId) {
				void earlyCachedPromise.then((cached) => {
					if (
						cached &&
						location.href === pageUrl &&
						activeRequestId === initialRequestId
					) {
						renderIntelligence(makeCachedPayload(urlAsin, cached), cached);
					}
				});
			}
			if (hydrationRetryAttemptedUrl !== pageUrl) {
				hydrationRetryAttemptedUrl = null;
			}
			const inspectionPromise = inspectPage();
			let inspection = await inspectionPromise;
			if (location.href !== pageUrl) {
				return;
			}
			if (
				inspection.status === "unavailable" &&
				document.querySelector("#dp-container, input#ASIN")
			) {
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
			}
			const fingerprint =
				inspection.status === "ready"
					? `${inspection.payload.productId}:${inspection.payload.sellerId}:${inspection.payload.dealPrice}:${inspection.payload.inStock}`
					: `${inspection.status}:${inspection.productId}:${inspection.errorCode}`;
			if (!force && fingerprint === lastFingerprint) {
				return;
			}

			const useInitialRequest =
				Boolean(initialRequestId) && urlAsin === initialUrlAsin && !initialRequestClaimed;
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
				urlAsin ??
				(inspection.status === "ready"
					? inspection.payload.productId
					: inspection.productId);
			const cachedPromise =
				productId === initialUrlAsin
					? earlyCachedPromise
					: productId
						? readCachedIntelligence(productId)
						: Promise.resolve(null);
			const intelligencePromise: Promise<unknown> | null = useInitialRequest
				? initialIntelligencePromise
				: productId
					? cachedPromise
							.then(() =>
								sendRuntimeMessage<unknown>({
									type: "FETCH_PRODUCT_INTELLIGENCE",
									platform: "amazon_in",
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
						makeCachedPayload(productId, cachedIntelligence),
						cachedIntelligence,
					);
				}
				const result = await intelligencePromise;
				if (activeRequestId !== requestId || location.href !== pageUrl) {
					return;
				}
				if (isProductIntelligenceResponse(result) && productId) {
					const payload = makeCachedPayload(productId, result);
					renderIntelligence(payload, result);
					cacheIntelligence(productId, result);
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

			const payload: ProductPayload = inspection.payload;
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
				cacheIntelligence(productId ?? payload.productId, result);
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

		browser.runtime.onMessage.addListener((message: unknown) => {
			if (!isRecord(message) || typeof message.type !== "string") {
				return;
			}
			if (message.type === "READ_PAGE_DIAGNOSTIC") {
				return classifyPage();
			}
			if (message.type === "RUN_MANUAL_FETCH") {
				return (async () => {
					await runExtraction(true);
					return classifyPage();
				})();
			}
		});

		void runExtraction(true);
		const anchor = await waitForAnchor();
		if (!anchor) {
			logger.chipMountFailed();
			mountFailureLogged = true;
			return;
		}

		let host = document.getElementById(CHIP_HOST_ID);
		if (!host) {
			host = document.createElement("div");
			host.id = CHIP_HOST_ID;
			host.dataset.daamUi = "true";
			host.style.cssText = "display:block;width:fit-content;margin:6px 0;";
			if (anchor.parentElement) {
				anchor.parentElement.insertBefore(host, anchor);
			} else {
				anchor.append(host);
			}
		}
		host.dataset.daamUi = "true";
		host.style.display = "block";
		chipHost = host;
		const shadowRoot = host.shadowRoot ?? host.attachShadow({ mode: "open" });
		chip = new Chip(
			shadowRoot,
			currentState ?? { status: "loading", context: makeContext(initialUrlAsin) },
			() => retryCurrent(),
		);
		const pageObserver = watchForChanges(() => {
			if (chipHost && !chipHost.isConnected) {
				void waitForAnchor().then((nextAnchor) => {
					if (!nextAnchor || !chipHost) {
						if (!mountFailureLogged) {
							logger.chipMountFailed();
							mountFailureLogged = true;
						}
						return;
					}
					if (nextAnchor.parentElement) {
						nextAnchor.parentElement.insertBefore(chipHost, nextAnchor);
					} else {
						nextAnchor.append(chipHost);
					}
					void runExtraction();
				});
				return;
			}
			void runExtraction();
		});
		const handleNavigation = (): void => {
			cancelHydrationRetry();
			void runExtraction(true);
		};
		window.addEventListener("popstate", handleNavigation);
		window.addEventListener("hashchange", handleNavigation);
		window.addEventListener("pagehide", () => {
			cancelHydrationRetry();
			pageObserver.disconnect();
			carouselHarvester.teardown();
		});
		window.addEventListener("pageshow", (event: PageTransitionEvent) => {
			if (event.persisted) {
				void runExtraction(true);
			}
		});
		document.addEventListener(
			"change",
			(event: Event) => {
				const target = event.target;
				if (
					target instanceof Element &&
					target.closest("#nav-search, #twotabsearchtextbox, [data-daam-ui='true']")
				) {
					return;
				}
				void runExtraction(false);
			},
			true,
		);
	},
});

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isAmazonListingUrl(url: string): boolean {
	try {
		const parsed = new URL(url);
		const hasPdpDomSignal = Boolean(document.querySelector("#dp-container, input#ASIN"));
		return (
			isAmazonDiscoveryPage(parsed) &&
			!(
				hasPdpDomSignal &&
				(!isAmazonListingPage(parsed) || /^\/l(?:\/|$)/i.test(parsed.pathname))
			)
		);
	} catch {
		return false;
	}
}
