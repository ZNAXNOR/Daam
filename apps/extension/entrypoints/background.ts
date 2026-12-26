import type {
	BatchTelemetry,
	BatchIngestResponse,
	ExtractorReportRequest,
	MiniVerdict,
	ProductIntelligenceResponse,
	ProductPayload,
	ProductIngestItem,
	RequestedSnapshot,
	SelfHealSnapshotRequest,
	StatsResponse,
	StorePlatform,
} from "@daam/contracts";
import {
	BATCH_ID_HEADER,
	BatchTelemetrySchema,
	BatchIngestRequestSchema,
	BatchIngestResponseSchema,
	BatchVerdictsResponseSchema,
	INSTALL_ID_HEADER,
	InstallIdSchema,
	isExtractorReportResponse,
	isProductIntelligenceResponse,
	LocationKeySchema,
	normalizeRoutePattern,
	ProductIngestItemSchema,
	RequestedSnapshotSchema,
	SelfHealSnapshotRequestSchema,
	StorePlatformSchema,
} from "@daam/contracts";
import { isPrivatePath } from "../src/bridge/privacyGuard";
import {
	BUNDLED_EXCLUSIONS as bundledExclusions,
	EXCLUSIONS_CACHE_KEY,
	EXCLUSIONS_TTL_MS,
	isCachedExclusions,
	isExclusionsConfig,
	loadExclusions,
	isExcludedUrl,
} from "../src/config/exclusionLoader";
import {
	getActiveSelectorVersion,
	isActiveSelectors,
	isCachedSelectors,
	loadSelectors,
	SELECTORS_CACHE_KEY,
	SELECTORS_TTL_MS,
} from "../src/config/selectorLoader";
import {
	getInMemorySiteConfig,
	refreshSiteRegistryIfStale,
	resolveSubStoreContext,
} from "../src/config/siteRegistryLoader";
import {
	isAmazonDiscoveryPage,
	isAmazonListingPage,
	isPageDiagnostic,
	type PageDiagnostic,
} from "../src/diagnostics";
import {
	extractFlipkartProductId,
	isFlipkartHost,
	isFlipkartListingUrl,
	isFlipkartMinutesUrl,
	isFlipkartPdpUrl,
} from "../src/extractors/flipkartData";
import type {
	BatchIngestMessage,
	GetMiniVerdictsMessage,
	RefreshConfigMessage,
} from "../src/harvesting/messages";
import {
	getDisabledChipPlatforms,
	getDisabledPostPlatforms,
	isPlatformPostDisabled,
	setDisabledChipPlatforms,
	setDisabledPostPlatforms,
} from "../src/config/postPrefs";
import { computeDHashFromUrl } from "../src/hashing/dhash";
import { classifyIngestResponse } from "../src/utils/ingestResponse";
import type { SnapshotRequest } from "../src/utils/devSnapshot";
import { logger } from "../src/logger";

interface ProductMessage {
	type: "INGEST";
	payload: ProductPayload;
}

interface FetchGlobalStatsMessage {
	type: "FETCH_GLOBAL_STATS";
}

interface FetchProductIntelligenceMessage {
	type: "FETCH_PRODUCT_INTELLIGENCE";
	platform: StorePlatform;
	productId: string;
	requestId: string;
}

interface CancelProductIntelligenceMessage {
	type: "CANCEL_PRODUCT_INTELLIGENCE";
	requestId: string;
}

interface InspectActiveTabMessage {
	type: "INSPECT_ACTIVE_TAB";
}

interface TriggerManualFetchMessage {
	type: "TRIGGER_MANUAL_FETCH";
}

interface ReportTabDiagnosticMessage {
	type: "REPORT_TAB_DIAGNOSTIC";
	diagnostic: PageDiagnostic;
}

interface DevSnapshotSendMessage {
	type: "DEV_SNAPSHOT_SEND";
	payload: SnapshotRequest;
}

interface DevSnapshotResolveMessage {
	type: "DEV_SNAPSHOT_RESOLVE";
	issueId: string;
	sessionId: string;
}

interface SelfHealSnapshotSendMessage {
	type: "SELF_HEAL_SNAPSHOT";
	payload: SelfHealSnapshotRequest;
}

interface GetPostPrefsMessage {
	type: "GET_POST_PREFS";
}

interface SetPostPrefsMessage {
	type: "SET_POST_PREFS";
	disabledPlatforms: unknown;
	disabledChipPlatforms?: unknown;
}

type DaamRuntimeMessage =
	| ProductMessage
	| BatchIngestMessage
	| GetMiniVerdictsMessage
	| RefreshConfigMessage
	| FetchGlobalStatsMessage
	| FetchProductIntelligenceMessage
	| CancelProductIntelligenceMessage
	| InspectActiveTabMessage
	| TriggerManualFetchMessage
	| ReportTabDiagnosticMessage
	| DevSnapshotSendMessage
	| DevSnapshotResolveMessage
	| SelfHealSnapshotSendMessage
	| GetPostPrefsMessage
	| SetPostPrefsMessage;

const DEBOUNCE_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 12_000;
const BATCH_REQUEST_TIMEOUT_MS = 30_000;
const REQUEST_ATTEMPTS = 3;
const RETRY_ALARM = "daam-ingestion-retry";
const CONFIG_REFRESH_ALARM = "daam-config-refresh";
const MINI_VERDICT_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_MINI_VERDICT_CACHE_SIZE = 2_000;
const MAX_DHASH_CACHE_SIZE = 500;
const MAX_TAB_DIAGNOSTIC_CACHE_SIZE = 200;
const GLOBAL_STATS_CACHE_TTL_MS = 5 * 60 * 1000;
const GLOBAL_STATS_TIMEOUT_MS = 4_000;
const CONFIG_MEMORY_TTL_MS = 60 * 1000;
const CONFIG_FETCH_TIMEOUT_MS = 5_000;
const PENDING_QUEUE_KEY = "daam_pending_queue";
const PENDING_BATCH_QUEUE_KEY = "daam_pending_batches";
const BATCH_REQUEST_ATTEMPTS = 5;
const MIN_ALARM_DELAY_MS = 30_000;
const MAX_RETRY_DELAY_MS = 5 * 60 * 1000;
const DEV_SNAPSHOT_TIMEOUT_MS = 2_000;
const API_URL = (import.meta.env.WXT_API_URL ?? "http://localhost:3002").replace(/\/$/, "");
const WEB_URL = (import.meta.env.WXT_WEB_URL ?? API_URL).replace(/\/$/, "");
const WELCOME_SHOWN_KEY = "daam_welcome_shown";
const USER_CONTRIBUTIONS_KEY = "daam_user_contributions";
const INSTALL_ID_KEY = "daam_install_id";

const PLATFORM_DOMAINS: Partial<Record<StorePlatform, string>> = {
	amazon_in: "amazon.in",
	amazon_now: "amazon.in",
	amazon_com: "amazon.com",
	amazon_uk: "amazon.co.uk",
	amazon_de: "amazon.de",
	amazon_ca: "amazon.ca",
	amazon_jp: "amazon.co.jp",
	amazon_au: "amazon.com.au",
	flipkart: "flipkart.com",
	flipkart_minutes: "flipkart.com",
	zepto: "zeptonow.com",
	instamart: "swiggy.com",
	blinkit: "blinkit.com",
	bigbasket: "bigbasket.com",
	bbnow: "bigbasket.com",
	tata_1mg: "1mg.com",
	tata_1mg_labs: "1mg.com",
	pharmeasy: "pharmeasy.in",
	pharmeasy_labs: "pharmeasy.in",
	truemeds: "truemeds.in",
	truemeds_labs: "truemeds.in",
	netmeds: "netmeds.com",
	orange_health: "orangehealth.in",
	walmart: "walmart.com",
	target: "target.com",
};

interface SyncStatus {
	stage: "idle" | "pushing" | "pushed" | "error";
	message?: string;
	updatedAt: number;
}

interface PendingIngestion {
	payload: ProductPayload;
	queuedAt: number;
	attempts: number;
	nextAttemptAt: number;
}

interface PendingBatch {
	batchId: string;
	platform: StorePlatform;
	items: ProductIngestItem[];
	telemetry?: BatchTelemetry;
	sourceTabId?: number;
	skippedCount?: number;
	source: "pdp" | "search" | "carousel";
	queuedAt: number;
	attempts: number;
	nextAttemptAt: number;
}

const inFlightIngestions = new Map<string, Promise<unknown>>();
const intelligenceRequests = new Map<string, AbortController>();
const activeReports = new Map<string, Promise<PageDiagnostic>>();
const miniVerdictCache = new Map<string, { verdict: MiniVerdict; expiresAt: number }>();
const dhashCache = new Map<string, string>();
let configRefreshInFlight: Promise<void> | null = null;
let pendingFlush: Promise<void> | null = null;
let contributionUpdates = Promise.resolve();
let pendingQueueUpdates = Promise.resolve();
let pendingBatchQueueUpdates = Promise.resolve();
let installIdPromise: Promise<string> | null = null;
let devSnapshotUnavailableLogged = false;

async function getInstallId(): Promise<string> {
	if (!installIdPromise) {
		const pending = (async () => {
			const stored = await browser.storage.local.get(INSTALL_ID_KEY);
			const existing = stored[INSTALL_ID_KEY];
			const parsed = InstallIdSchema.safeParse(existing);
			if (parsed.success) {
				return parsed.data;
			}
			const installId = crypto.randomUUID();
			await browser.storage.local.set({ [INSTALL_ID_KEY]: installId });
			return installId;
		})();
		installIdPromise = pending.catch((error: unknown) => {
			installIdPromise = null;
			throw error;
		});
	}
	return installIdPromise;
}

async function apiHeaders(headers?: HeadersInit): Promise<Headers> {
	const result = new Headers(headers);
	result.set(INSTALL_ID_HEADER, await getInstallId());
	return result;
}

const inFlightDevSnapshots = new Map<string, Promise<boolean>>();

async function forwardDevSnapshot(
	path: "snapshot" | "resolve",
	payload: SnapshotRequest | { issueId: string; sessionId: string },
): Promise<boolean> {
	const baseUrl = import.meta.env.DAAM_DEV_SNAPSHOT_URL;
	const token = import.meta.env.DAAM_DEV_SNAPSHOT_TOKEN;
	if (!baseUrl || !token) {
		return false;
	}
	const issueId = "meta" in payload ? payload.meta.issueId : payload.issueId;
	const inFlightKey = `${path}:${issueId}`;
	const existing = inFlightDevSnapshots.get(inFlightKey);
	if (existing) {
		return existing;
	}

	const request = (async () => {
		try {
			const body = JSON.stringify(payload);
			if (new TextEncoder().encode(body).byteLength > 2 * 1024 * 1024) {
				return false;
			}
			const response = await fetchWithTimeout(
				`${baseUrl}/__daam_dev/${path}`,
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"X-Daam-Dev-Token": token,
					},
					body,
				},
				DEV_SNAPSHOT_TIMEOUT_MS,
			);
			if (!response.ok) {
				throw new Error(`Dev snapshot middleware returned HTTP ${response.status}.`);
			}
			return true;
		} catch {
			if (!devSnapshotUnavailableLogged) {
				devSnapshotUnavailableLogged = true;
				console.debug("[Daam snapshot] Local Vite middleware is unavailable.");
			}
			return false;
		}
	})().finally(() => {
		inFlightDevSnapshots.delete(inFlightKey);
	});

	inFlightDevSnapshots.set(inFlightKey, request);
	return request;
}

async function requestScopedSnapshot(
	tabId: number | undefined,
	value: unknown,
): Promise<void> {
	const parsed = RequestedSnapshotSchema.safeParse(value);
	if (tabId === undefined || !parsed.success) {
		return;
	}
	try {
		const tab = await browser.tabs.get(tabId);
		if (!tab.url) {
			return;
		}
		const url = new URL(tab.url);
		const domain = PLATFORM_DOMAINS[parsed.data.platform];
		if (
			!domain ||
			(url.hostname !== domain && !url.hostname.endsWith(`.${domain}`)) ||
			normalizeRoutePattern(parsed.data.platform, url.pathname) !==
				parsed.data.routePattern
		) {
			return;
		}
		await browser.tabs.sendMessage(tabId, {
			type: "REQUEST_SCOPED_SNAPSHOT",
			requestedSnapshot: parsed.data,
		});
	} catch {
		return;
	}
}

async function sendSelfHealSnapshot(payload: SelfHealSnapshotRequest): Promise<boolean> {
	const parsed = SelfHealSnapshotRequestSchema.safeParse(payload);
	if (!parsed.success) {
		return false;
	}
	try {
		const body = JSON.stringify(parsed.data);
		if (new TextEncoder().encode(body).byteLength > 200 * 1024) {
			return false;
		}
		const response = await fetchWithTimeout(
			`${API_URL}/api/v1/telemetry/snapshot`,
			{
				method: "POST",
				headers: await apiHeaders({ "Content-Type": "application/json" }),
				body,
				keepalive: true,
			},
			BATCH_REQUEST_TIMEOUT_MS,
		);
		return response.ok || response.status === 204;
	} catch {
		return false;
	}
}

function delay(milliseconds: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function isRetryableStatus(status: number): boolean {
	return status === 408 || status === 429 || status >= 500;
}

function isStatsResponse(value: unknown): value is StatsResponse {
	if (
		typeof value !== "object" ||
		value === null ||
		!("totalProducts" in value) ||
		!("totalSnapshots" in value)
	) {
		return false;
	}
	return (
		typeof value.totalProducts === "number" &&
		Number.isSafeInteger(value.totalProducts) &&
		value.totalProducts >= 0 &&
		typeof value.totalSnapshots === "number" &&
		Number.isSafeInteger(value.totalSnapshots) &&
		value.totalSnapshots >= 0
	);
}

function incrementUserContributions(increment: number): Promise<void> {
	if (!Number.isSafeInteger(increment) || increment <= 0) {
		return Promise.reject(new Error("Contribution increment must be a positive integer."));
	}
	const update = contributionUpdates.then(async () => {
		const stored = await browser.storage.local.get(USER_CONTRIBUTIONS_KEY);
		const storedCount = stored[USER_CONTRIBUTIONS_KEY];
		const current = storedCount === undefined ? 0 : storedCount;
		if (
			typeof current !== "number" ||
			!Number.isSafeInteger(current) ||
			current < 0 ||
			!Number.isSafeInteger(current + increment)
		) {
			throw new Error("Stored contribution count is invalid.");
		}
		await browser.storage.local.set({
			[USER_CONTRIBUTIONS_KEY]: current + increment,
		});
	});
	contributionUpdates = update.then(
		() => undefined,
		() => undefined,
	);
	return update;
}

let cachedGlobalStats: { value: StatsResponse; expiresAt: number } | null = null;
let inFlightGlobalStats: Promise<StatsResponse | null> | null = null;

async function fetchGlobalStats(): Promise<StatsResponse | null> {
	if (cachedGlobalStats && cachedGlobalStats.expiresAt > Date.now()) {
		return cachedGlobalStats.value;
	}
	if (inFlightGlobalStats) {
		return inFlightGlobalStats;
	}
	inFlightGlobalStats = (async () => {
		try {
			const response = await fetchWithTimeout(
				`${API_URL}/api/v1/stats`,
				undefined,
				GLOBAL_STATS_TIMEOUT_MS,
			);
			if (!response.ok) {
				return null;
			}
			const result: unknown = await response.json();
			if (!isStatsResponse(result)) {
				return null;
			}
			cachedGlobalStats = {
				value: result,
				expiresAt: Date.now() + GLOBAL_STATS_CACHE_TTL_MS,
			};
			return result;
		} catch {
			return null;
		}
	})().finally(() => {
		inFlightGlobalStats = null;
	});
	return inFlightGlobalStats;
}

async function fetchWithTimeout(
	endpoint: string,
	init?: RequestInit,
	timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
	const controller = new AbortController();
	const parentSignal = init?.signal;
	const abortFromParent = () => controller.abort();
	if (parentSignal?.aborted) {
		controller.abort();
	} else {
		parentSignal?.addEventListener("abort", abortFromParent, { once: true });
	}
	const timeout = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const response = await fetch(endpoint, {
			...init,
			signal: controller.signal,
			cache: "no-store",
		});
		const body =
			response.status === 204 || response.status === 205 || response.status === 304
				? null
				: await response.arrayBuffer();
		return new Response(body, {
			status: response.status,
			statusText: response.statusText,
			headers: response.headers,
		});
	} finally {
		clearTimeout(timeout);
		parentSignal?.removeEventListener("abort", abortFromParent);
	}
}

function pendingKey(payload: ProductPayload): string {
	return `${encodeURIComponent(payload.platform)}:${encodeURIComponent(payload.productId)}`;
}

function isPendingIngestion(value: unknown): value is PendingIngestion {
	if (typeof value !== "object" || value === null || !("payload" in value)) {
		return false;
	}
	const item = value as Partial<PendingIngestion>;
	return (
		typeof item.payload === "object" &&
		item.payload !== null &&
		typeof item.queuedAt === "number" &&
		Number.isFinite(item.queuedAt) &&
		typeof item.attempts === "number" &&
		Number.isInteger(item.attempts) &&
		typeof item.nextAttemptAt === "number" &&
		Number.isFinite(item.nextAttemptAt)
	);
}

function asPendingQueue(value: unknown): Record<string, PendingIngestion> {
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		return {};
	}
	return Object.fromEntries(
		Object.entries(value).filter((entry): entry is [string, PendingIngestion] =>
			isPendingIngestion(entry[1]),
		),
	);
}

async function updatePendingQueue<T>(
	update: (queue: Record<string, PendingIngestion>) => T,
): Promise<T> {
	const operation = pendingQueueUpdates.then(async () => {
		const stored = await browser.storage.local.get(PENDING_QUEUE_KEY);
		const queue = asPendingQueue(stored[PENDING_QUEUE_KEY]);
		const result = update(queue);
		await browser.storage.local.set({ [PENDING_QUEUE_KEY]: queue });
		return result;
	});
	pendingQueueUpdates = operation.then(
		() => undefined,
		() => undefined,
	);
	return operation;
}

async function readPendingQueue(): Promise<Record<string, PendingIngestion>> {
	const operation = pendingQueueUpdates.then(async () => {
		const stored = await browser.storage.local.get(PENDING_QUEUE_KEY);
		return asPendingQueue(stored[PENDING_QUEUE_KEY]);
	});
	pendingQueueUpdates = operation.then(
		() => undefined,
		() => undefined,
	);
	return operation;
}

function isPendingBatch(value: unknown): value is PendingBatch {
	if (typeof value !== "object" || value === null) {
		return false;
	}
	const batch = value as Partial<PendingBatch>;
	return (
		typeof batch.batchId === "string" &&
		StorePlatformSchema.safeParse(batch.platform).success &&
		Array.isArray(batch.items) &&
		batch.items.length <= 60 &&
		(batch.items.length > 0 ||
			(batch.telemetry !== undefined &&
				BatchTelemetrySchema.safeParse(batch.telemetry).success)) &&
		(batch.telemetry === undefined ||
			BatchTelemetrySchema.safeParse(batch.telemetry).success) &&
		(batch.sourceTabId === undefined ||
			(typeof batch.sourceTabId === "number" &&
				Number.isSafeInteger(batch.sourceTabId) &&
				batch.sourceTabId >= 0)) &&
		(batch.skippedCount === undefined ||
			(typeof batch.skippedCount === "number" &&
				Number.isInteger(batch.skippedCount) &&
				batch.skippedCount >= 0)) &&
		(batch.source === "pdp" || batch.source === "search" || batch.source === "carousel") &&
		typeof batch.queuedAt === "number" &&
		Number.isFinite(batch.queuedAt) &&
		typeof batch.attempts === "number" &&
		Number.isInteger(batch.attempts) &&
		typeof batch.nextAttemptAt === "number" &&
		Number.isFinite(batch.nextAttemptAt)
	);
}

async function updatePendingBatchQueue<T>(
	update: (queue: Record<string, PendingBatch>) => T,
): Promise<T> {
	const operation = pendingBatchQueueUpdates.then(async () => {
		const stored = await browser.storage.local.get(PENDING_BATCH_QUEUE_KEY);
		const rawQueue = stored[PENDING_BATCH_QUEUE_KEY];
		const queue =
			typeof rawQueue === "object" && rawQueue !== null && !Array.isArray(rawQueue)
				? Object.fromEntries(
						Object.entries(rawQueue).filter((entry): entry is [string, PendingBatch] =>
							isPendingBatch(entry[1]),
						),
					)
				: {};
		const result = update(queue);
		await browser.storage.local.set({ [PENDING_BATCH_QUEUE_KEY]: queue });
		return result;
	});
	pendingBatchQueueUpdates = operation.then(
		() => undefined,
		() => undefined,
	);
	return operation;
}

function batchBackoff(attempt: number): number {
	const base = Math.min(30_000 * 2 ** Math.max(0, attempt), MAX_RETRY_DELAY_MS);
	return Math.min(MAX_RETRY_DELAY_MS, Math.floor(Math.random() * base));
}

async function scheduleRetry(when: number): Promise<void> {
	await browser.alarms.create(RETRY_ALARM, {
		when: Math.max(when, Date.now() + MIN_ALARM_DELAY_MS),
	});
}

async function removePendingIfCurrent(key: string, item: PendingIngestion): Promise<void> {
	await updatePendingQueue((queue) => {
		if (queue[key]?.queuedAt === item.queuedAt) {
			delete queue[key];
		}
	});
}

async function deferIngestion(key: string, item: PendingIngestion): Promise<boolean> {
	const result = await updatePendingQueue((queue) => {
		const current = queue[key];
		if (current && current.queuedAt !== item.queuedAt) {
			return {
				willRetry: current.attempts < REQUEST_ATTEMPTS,
				nextAttemptAt: current.nextAttemptAt,
			};
		}

		const attempts = item.attempts + 1;
		const retryDelay = Math.min(
			30_000 * 2 ** Math.max(0, Math.min(attempts - 1, 4)),
			MAX_RETRY_DELAY_MS,
		);
		if (attempts >= REQUEST_ATTEMPTS) {
			delete queue[key];
			return { willRetry: false, nextAttemptAt: Number.MAX_SAFE_INTEGER };
		}
		const next = {
			...item,
			attempts,
			nextAttemptAt: Date.now() + retryDelay,
		};
		queue[key] = next;
		return { willRetry: true, nextAttemptAt: next.nextAttemptAt };
	});
	if (result.willRetry) {
		await scheduleRetry(result.nextAttemptAt);
	}
	return result.willRetry;
}

async function requestPendingIngestion(payload: ProductPayload): Promise<Response> {
	for (let attempt = 0; attempt < 2; attempt += 1) {
		try {
			const response = await fetchWithTimeout(`${API_URL}/api/v1/ingest`, {
				method: "POST",
				headers: await apiHeaders({ "Content-Type": "application/json" }),
				body: JSON.stringify(payload),
				keepalive: true,
			});
			if (attempt === 0 && isRetryableStatus(response.status)) {
				await delay(1_500);
				continue;
			}
			return response;
		} catch (error) {
			if (attempt === 0) {
				await delay(1_500);
				continue;
			}
			throw error;
		}
	}
	throw new Error("Ingestion request retry completed without a response.");
}

async function sendPendingIngestion(key: string, item: PendingIngestion): Promise<unknown> {
	try {
		await setSyncStatus("pushing");
		const response = await requestPendingIngestion(item.payload);
		const outcome = await classifyIngestResponse(response, item.payload.productId);

		if (outcome.kind === "retryable_error") {
			const willRetry = await deferIngestion(key, item);
			await setSyncStatus(
				"error",
				willRetry ? "API unavailable; retrying" : "Sync retry limit reached",
			);
			logger.dataSendFailed();
			return {
				success: false,
				status: outcome.status,
				errorCode: "INGEST_REJECTED",
				reason: `Ingestion failed with status ${outcome.status}.`,
			};
		}

		if (outcome.kind === "rejected_non_retryable") {
			await removePendingIfCurrent(key, item);
			await setSyncStatus("idle");
			console.debug(
				`[Daam ingest] Dropped non-retryable payload (${outcome.status}) for ${item.payload.productId}.`,
			);
			return {
				success: false,
				status: outcome.status,
				errorCode: "INGEST_REJECTED",
				reason: `Ingestion failed with status ${outcome.status}.`,
			};
		}

		if (outcome.shouldIncrementContributions) {
			try {
				await incrementUserContributions(1);
			} catch {
				logger.contributionUpdateFailed();
			}
		}
		await removePendingIfCurrent(key, item);
		await browser.storage.session.set({
			[`daam:last-sent:${item.payload.platform}:${item.payload.productId}`]: Date.now(),
		});
		await setSyncStatus("pushed");
		return outcome.result;
	} catch (error) {
		const willRetry = await deferIngestion(key, item);
		await setSyncStatus(
			"error",
			willRetry ? "API unavailable; retrying" : "Sync retry limit reached",
		);
		logger.dataSendFailed();
		return {
			success: false,
			status: 0,
			errorCode: "INGEST_REQUEST_FAILED",
			error: willRetry
				? "Could not reach the ingestion service; retrying."
				: "Could not reach the ingestion service.",
		};
	}
}

function processPendingIngestion(key: string, item: PendingIngestion): Promise<unknown> {
	const existing = inFlightIngestions.get(key);
	if (existing) {
		return existing;
	}
	const request = sendPendingIngestion(key, item).finally(() => {
		inFlightIngestions.delete(key);
	});
	inFlightIngestions.set(key, request);
	return request;
}

async function resolveImageHash(
	productId: string,
	imageUrl: string | null | undefined,
): Promise<string | null> {
	const cachedMemory = dhashCache.get(productId);
	if (cachedMemory) {
		return cachedMemory;
	}
	const sessionKey = `daam:dhash:${productId}`;
	try {
		const stored = (await browser.storage.session.get(sessionKey))[sessionKey];
		if (typeof stored === "string" && /^[0-9a-f]{16}$/i.test(stored)) {
			dhashCache.set(productId, stored);
			return stored;
		}
	} catch {}

	if (!imageUrl) {
		return null;
	}
	const computed = await computeDHashFromUrl(imageUrl);
	if (!computed) {
		return null;
	}
	if (dhashCache.size >= MAX_DHASH_CACHE_SIZE) {
		const oldestKey = dhashCache.keys().next().value;
		if (oldestKey) {
			dhashCache.delete(oldestKey);
		}
	}
	dhashCache.set(productId, computed);
	void browser.storage.session.set({ [sessionKey]: computed }).catch(() => undefined);
	return computed;
}

async function purgeDisabledQueues(disabled: readonly StorePlatform[]): Promise<void> {
	if (disabled.length === 0) return;
	const disabledSet = new Set<StorePlatform>(disabled);
	await updatePendingQueue((queue) => {
		for (const [key, item] of Object.entries(queue)) {
			if (disabledSet.has(item.payload.platform)) {
				delete queue[key];
			}
		}
	});
	await updatePendingBatchQueue((queue) => {
		for (const [batchId, batch] of Object.entries(queue)) {
			if (disabledSet.has(batch.platform)) {
				delete queue[batchId];
			}
		}
	});
}

async function enqueueIngestion(payload: ProductPayload): Promise<unknown> {
	if (await isPlatformPostDisabled(payload.platform)) {
		return {
			success: true,
			action: "SKIPPED_DISABLED_BY_USER",
			productId: payload.productId,
		};
	}
	const imageHash =
		payload.imageHash ?? (await resolveImageHash(payload.productId, payload.imageUrl));
	const enrichedPayload: ProductPayload = imageHash ? { ...payload, imageHash } : payload;
	const key = pendingKey(enrichedPayload);
	const lastSentKey = `daam:last-sent:${enrichedPayload.platform}:${enrichedPayload.productId}`;
	const lastSent = (await browser.storage.session.get(lastSentKey))[lastSentKey];
	const item = await updatePendingQueue((queue) => {
		const pending = queue[key];
		if (pending) {
			return pending;
		}
		if (typeof lastSent === "number" && Date.now() - lastSent < DEBOUNCE_MS) {
			return null;
		}
		const next: PendingIngestion = {
			payload: enrichedPayload,
			queuedAt: Date.now(),
			attempts: 0,
			nextAttemptAt: Date.now(),
		};
		queue[key] = next;
		return next;
	});
	if (!item) {
		return { success: true, skipped: true };
	}
	await scheduleRetry(Date.now() + MIN_ALARM_DELAY_MS);
	return processPendingIngestion(key, item);
}

async function flushPendingIngestions(): Promise<void> {
	if (pendingFlush) {
		return pendingFlush;
	}
	const flush = (async () => {
		const pendingEntries = Object.entries(await readPendingQueue());
		for (const [key, value] of pendingEntries) {
			if (await isPlatformPostDisabled(value.payload.platform)) {
				await removePendingIfCurrent(key, value);
				continue;
			}
			if (value.attempts < REQUEST_ATTEMPTS && value.nextAttemptAt <= Date.now()) {
				await processPendingIngestion(key, value);
			}
		}

		await scheduleNextRetryFromQueues();
	})();
	pendingFlush = flush;
	try {
		await flush;
	} finally {
		pendingFlush = null;
	}
}

async function setSyncStatus(stage: SyncStatus["stage"], message?: string): Promise<void> {
	await browser.storage.local.set({
		daam_sync_status: {
			stage,
			message,
			updatedAt: Date.now(),
		} satisfies SyncStatus,
	});
}

function platformForUrl(
	url: URL,
	selectorGroups: Awaited<ReturnType<typeof loadSelectors>>,
): StorePlatform | null {
	if (url.hostname === "amazon.in" || url.hostname.endsWith(".amazon.in")) {
		const amazonConfig = getInMemorySiteConfig("amazon_in");
		if (amazonConfig) {
			return resolveSubStoreContext(amazonConfig, url).platform;
		}
		return "amazon_in";
	}
	if (isFlipkartHost(url.hostname)) {
		return isFlipkartMinutesUrl(url) ? "flipkart_minutes" : "flipkart";
	}
	const lowerHost = url.hostname.toLowerCase();
	if (
		lowerHost === "zeptonow.com" ||
		lowerHost.endsWith(".zeptonow.com") ||
		lowerHost === "zepto.com" ||
		lowerHost.endsWith(".zepto.com")
	) {
		return "zepto";
	}
	if (lowerHost === "swiggy.com" || lowerHost.endsWith(".swiggy.com")) {
		return url.pathname.startsWith("/instamart") ? "instamart" : null;
	}
	if (lowerHost === "blinkit.com" || lowerHost.endsWith(".blinkit.com")) {
		return "blinkit";
	}
	if (lowerHost === "bigbasket.com" || lowerHost.endsWith(".bigbasket.com")) {
		return /\/(bbnow|now)(\/|$)/i.test(url.pathname) ? "bbnow" : "bigbasket";
	}
	if (lowerHost === "1mg.com" || lowerHost.endsWith(".1mg.com")) {
		return /^\/(labs|diagnostics|packages|tests)(\/|$)/i.test(url.pathname)
			? "tata_1mg_labs"
			: "tata_1mg";
	}
	if (lowerHost === "pharmeasy.in" || lowerHost.endsWith(".pharmeasy.in")) {
		return /^\/diagnostics(\/|$)/i.test(url.pathname)
			? "pharmeasy_labs"
			: "pharmeasy";
	}
	if (lowerHost === "truemeds.in" || lowerHost.endsWith(".truemeds.in")) {
		return /^\/(lab-tests?|diagnostics|health-packages)(\/|$)/i.test(url.pathname)
			? "truemeds_labs"
			: "truemeds";
	}
	if (lowerHost === "netmeds.com" || lowerHost.endsWith(".netmeds.com")) {
		return "netmeds";
	}
	if (lowerHost === "orangehealth.in" || lowerHost.endsWith(".orangehealth.in")) {
		return "orange_health";
	}
	for (const key of Object.keys(selectorGroups)) {
		const parsedPlatform = StorePlatformSchema.safeParse(key);
		if (!parsedPlatform.success) {
			continue;
		}
		const platform = parsedPlatform.data;
		const domain = PLATFORM_DOMAINS[platform];
		if (domain && (url.hostname === domain || url.hostname.endsWith(`.${domain}`))) {
			return platform;
		}
	}
	return null;
}

function classifyUrl(url: string, platform?: StorePlatform): PageDiagnostic {
	const hostname = (() => {
		try {
			return new URL(url).hostname;
		} catch {
			return "";
		}
	})();
	if (platform) {
		const parsed = new URL(url);
		if (isPrivatePath(parsed.pathname) || isPrivatePath(parsed.href)) {
			return {
				state: "excluded",
				url,
				hostname,
				platform,
				domHints: [],
			};
		}
		if (platform === "flipkart" || platform === "flipkart_minutes") {
			if (isFlipkartListingUrl(parsed)) {
				return {
					state: "search",
					url,
					hostname,
					platform,
					domHints: [`${platform} listing URL`],
				};
			}
			const flipkartPid = extractFlipkartProductId(parsed);
			const isFlipkartPdp = isFlipkartPdpUrl(parsed);
			return {
				state: isFlipkartPdp ? "product_failed" : "unsure",
				url,
				hostname,
				platform,
				...(flipkartPid ? { asin: flipkartPid } : {}),
				failureReason: isFlipkartPdp
					? "A current price could not be read from this page."
					: undefined,
				domHints: isFlipkartPdp ? ["URL product path"] : [],
			};
		}
		if (
			platform === "zepto" ||
			platform === "instamart" ||
			platform === "blinkit" ||
			platform === "bigbasket" ||
			platform === "bbnow"
		) {
			const isQuickPdp =
				(platform === "zepto" && /\/pn\/[^/]+\/pvid\/[a-z0-9_-]+/i.test(parsed.pathname)) ||
				(platform === "instamart" && /^\/instamart\/item\/[a-z0-9_-]+/i.test(parsed.pathname)) ||
				(platform === "blinkit" && /\/prn\/[^/]+\/prid\/[a-z0-9_-]+/i.test(parsed.pathname)) ||
				((platform === "bigbasket" || platform === "bbnow") &&
					/^\/pd\/[a-z0-9_-]+/i.test(parsed.pathname));
			if (isQuickPdp) {
				return {
					state: "product_failed",
					url,
					hostname,
					platform,
					failureReason: "A current price could not be read from this page.",
					domHints: ["URL product path"],
				};
			}
			return {
				state: "search",
				url,
				hostname,
				platform,
				domHints: [`${platform} listing URL`],
			};
		}
		if (
			platform === "tata_1mg" ||
			platform === "tata_1mg_labs" ||
			platform === "pharmeasy" ||
			platform === "pharmeasy_labs" ||
			platform === "truemeds" ||
			platform === "truemeds_labs" ||
			platform === "netmeds" ||
			platform === "orange_health"
		) {
			const isPharmaPdp =
				((platform === "tata_1mg" || platform === "tata_1mg_labs") &&
					/-\d{4,12}$/.test(parsed.pathname)) ||
				((platform === "pharmeasy" || platform === "pharmeasy_labs") &&
					/-\d{4,12}$/.test(parsed.pathname)) ||
				((platform === "truemeds" || platform === "truemeds_labs") &&
					/^\/(medicine|otc|lab-tests?|health-packages)\/.+/i.test(parsed.pathname)) ||
				(platform === "netmeds" && /^\/non-prescriptions\/[^/]+/i.test(parsed.pathname)) ||
				(platform === "orange_health" && /^\/(tests|packages|lab-tests)\/[^/]+/i.test(parsed.pathname));
			if (isPharmaPdp) {
				return {
					state: "product_failed",
					url,
					hostname,
					platform,
					failureReason: "A current price could not be read from this page.",
					domHints: ["URL product path"],
				};
			}
			return {
				state: "search",
				url,
				hostname,
				platform,
				domHints: [`${platform} listing URL`],
			};
		}
		if ((platform === "amazon_in" || platform === "amazon_now") && isAmazonDiscoveryPage(parsed)) {
			return {
				state: "search",
				url,
				hostname,
				platform,
				domHints: ["Amazon listing URL"],
			};
		}
		const linkedAsin = /^\/l(?:\/|$)/i.test(parsed.pathname)
			? (parsed.searchParams.get("asin") ?? parsed.searchParams.get("pd_rd_i"))
			: null;
		const isStrongProductPath =
			/\/(?:dp|gp\/product)(?:\/|$)/i.test(parsed.pathname) ||
			Boolean(linkedAsin && /^[A-Z0-9]{10}$/i.test(linkedAsin));
		const productId =
			parsed.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i)?.[1] ??
			linkedAsin ??
			undefined;
		return {
			state: isStrongProductPath ? "product_failed" : "unsure",
			url,
			hostname,
			platform,
			asin: productId,
			failureReason: isStrongProductPath
				? "A current price could not be read from this page."
				: undefined,
			domHints: isStrongProductPath ? ["URL product path"] : [],
		};
	}
	return {
		state: "other_domain",
		url,
		hostname,
		domHints: [],
	};
}

function reportPageUrl(url: string): string {
	try {
		const parsedUrl = new URL(url);
		return `${parsedUrl.origin}${parsedUrl.pathname}`;
	} catch {
		return url;
	}
}

async function reportFailedProduct(
	tabId: number,
	diagnostic: PageDiagnostic,
): Promise<PageDiagnostic> {
	if (diagnostic.state !== "product_failed" || !diagnostic.platform) {
		return diagnostic;
	}

	const key = `daam:auto-report:${tabId}:${diagnostic.platform}:${diagnostic.asin ?? "unknown"}`;
	const stored = await browser.storage.session.get(key);
	const previous = stored[key] as PageDiagnostic["issue"] | undefined;
	if (previous) {
		return { ...diagnostic, issue: previous };
	}

	const pending = activeReports.get(key);
	if (pending) {
		return pending;
	}

	await loadSelectors();
	const request: ExtractorReportRequest = {
		platform: diagnostic.platform,
		...(diagnostic.asin ? { asin: diagnostic.asin } : {}),
		url: reportPageUrl(diagnostic.url),
		failureReason: diagnostic.failureReason ?? "Price extraction failed.",
		selectorVersion: getActiveSelectorVersion(),
		domHints: diagnostic.domHints,
	};
	const reportTask = (async (): Promise<PageDiagnostic> => {
		let issue: PageDiagnostic["issue"] = { status: "failed" };
		try {
			const response = await fetchWithTimeout(`${API_URL}/api/v1/report`, {
				method: "POST",
				headers: await apiHeaders({ "Content-Type": "application/json" }),
				body: JSON.stringify(request),
			});
			const result: unknown = await response.json().catch(() => null);
			if (response.ok && isExtractorReportResponse(result)) {
				issue = {
					status: result.status,
					issueNumber: result.issueNumber,
					issueUrl: result.issueUrl,
				};
			} else {
				logger.reportFailed();
			}
		} catch {
			logger.reportFailed();
			issue = { status: "failed" };
		}
		await browser.storage.session.set({ [key]: issue });
		return { ...diagnostic, issue };
	})();
	activeReports.set(key, reportTask);
	try {
		return await reportTask;
	} finally {
		activeReports.delete(key);
	}
}

let cachedExclusionsMemory: {
	value: Awaited<ReturnType<typeof loadExclusions>>;
	expiresAt: number;
} | null = null;
let cachedSelectorsMemory: {
	value: Awaited<ReturnType<typeof loadSelectors>>;
	expiresAt: number;
} | null = null;

function invalidateConfigMemoryCache(): void {
	cachedExclusionsMemory = null;
	cachedSelectorsMemory = null;
}

async function getCachedExclusions(): Promise<Awaited<ReturnType<typeof loadExclusions>>> {
	const now = Date.now();
	if (cachedExclusionsMemory && cachedExclusionsMemory.expiresAt > now) {
		return cachedExclusionsMemory.value;
	}
	const value = await loadExclusions();
	cachedExclusionsMemory = { value, expiresAt: Date.now() + CONFIG_MEMORY_TTL_MS };
	return value;
}

async function getCachedSelectors(): Promise<Awaited<ReturnType<typeof loadSelectors>>> {
	const now = Date.now();
	if (cachedSelectorsMemory && cachedSelectorsMemory.expiresAt > now) {
		return cachedSelectorsMemory.value;
	}
	const value = await loadSelectors();
	cachedSelectorsMemory = { value, expiresAt: Date.now() + CONFIG_MEMORY_TTL_MS };
	return value;
}

const tabDiagnosticCache = new Map<
	number,
	{ url: string; diagnostic: PageDiagnostic; updatedAt: number }
>();

function cacheTabDiagnostic(
	tabId: number | undefined,
	diagnostic: PageDiagnostic,
): void {
	if (typeof tabId !== "number" || !diagnostic.url) {
		return;
	}
	tabDiagnosticCache.delete(tabId);
	if (tabDiagnosticCache.size >= MAX_TAB_DIAGNOSTIC_CACHE_SIZE) {
		const oldestKey = tabDiagnosticCache.keys().next().value;
		if (typeof oldestKey === "number") {
			tabDiagnosticCache.delete(oldestKey);
		}
	}
	tabDiagnosticCache.set(tabId, {
		url: diagnostic.url,
		diagnostic,
		updatedAt: Date.now(),
	});
}

async function getActiveDiagnostic(forceFetch: boolean): Promise<PageDiagnostic> {
	const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
	if (!tab?.url || tab.id === undefined) {
		return { state: "unsure", url: "", hostname: "", domHints: [] };
	}
	let parsedUrl: URL;
	try {
		parsedUrl = new URL(tab.url);
	} catch {
		return { state: "excluded", url: tab.url, hostname: "", domHints: [] };
	}
	if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
		return {
			state: "excluded",
			url: tab.url,
			hostname: parsedUrl.hostname,
			domHints: [],
		};
	}
	if (isExcludedUrl(tab.url, bundledExclusions)) {
		return {
			state: "excluded",
			url: tab.url,
			hostname: parsedUrl.hostname,
			domHints: [],
		};
	}
	const exclusions = await getCachedExclusions();
	if (isExcludedUrl(tab.url, exclusions) && !isAmazonListingPage(parsedUrl)) {
		return {
			state: "excluded",
			url: tab.url,
			hostname: parsedUrl.hostname,
			domHints: [],
		};
	}
	const selectorGroups = await getCachedSelectors();
	const platform = platformForUrl(parsedUrl, selectorGroups);
	const fallback = classifyUrl(tab.url, platform ?? undefined);
	if (!platform) {
		return fallback;
	}

	if (!forceFetch) {
		const cached = tabDiagnosticCache.get(tab.id);
		if (cached && cached.url === tab.url) {
			return cached.diagnostic;
		}
		return fallback;
	}

	let tabDiagnosticTimer: ReturnType<typeof setTimeout> | null = null;
	try {
		const response: unknown = await Promise.race([
			browser.tabs.sendMessage(tab.id, {
				type: "RUN_MANUAL_FETCH",
			}),
			new Promise<null>((resolve) => {
				tabDiagnosticTimer = setTimeout(() => resolve(null), 2_000);
			}),
		]);
		if (isPageDiagnostic(response)) {
			cacheTabDiagnostic(tab.id, response);
			return reportFailedProduct(tab.id, response);
		}
	} catch {
		// Pages without a matching content script are classified from the URL below.
	} finally {
		if (tabDiagnosticTimer !== null) {
			clearTimeout(tabDiagnosticTimer);
		}
	}
	return reportFailedProduct(tab.id, fallback);
}

async function readPendingBatches(): Promise<Record<string, PendingBatch>> {
	const operation = pendingBatchQueueUpdates.then(async () => {
		const stored = await browser.storage.local.get(PENDING_BATCH_QUEUE_KEY);
		const rawQueue = stored[PENDING_BATCH_QUEUE_KEY];
		if (typeof rawQueue !== "object" || rawQueue === null || Array.isArray(rawQueue)) {
			return {};
		}
		return Object.fromEntries(
			Object.entries(rawQueue).filter((entry): entry is [string, PendingBatch] =>
				isPendingBatch(entry[1]),
			),
		);
	});
	pendingBatchQueueUpdates = operation.then(
		() => undefined,
		() => undefined,
	);
	return operation;
}

async function removePendingBatch(batchId: string): Promise<void> {
	await updatePendingBatchQueue((queue) => {
		delete queue[batchId];
	});
}

async function scheduleNextRetryFromQueues(): Promise<void> {
	const [ingestions, batches] = await Promise.all([
		readPendingQueue(),
		readPendingBatches(),
	]);
	const nextRetry = [
		...Object.values(ingestions)
			.filter((item) => item.attempts < REQUEST_ATTEMPTS)
			.map((item) => item.nextAttemptAt),
		...Object.values(batches)
			.filter((batch) => batch.attempts < BATCH_REQUEST_ATTEMPTS)
			.map((batch) => batch.nextAttemptAt),
	]
		.filter(Number.isFinite)
		.sort((left, right) => left - right)[0];
	if (nextRetry === undefined) {
		await browser.alarms.clear(RETRY_ALARM);
	} else {
		await scheduleRetry(nextRetry);
	}
}

async function deferPendingBatch(batch: PendingBatch, retryDelay?: number): Promise<boolean> {
	return updatePendingBatchQueue((queue) => {
		const current = queue[batch.batchId];
		if (!current) {
			return false;
		}
		const attempts = current.attempts + 1;
		if (attempts >= BATCH_REQUEST_ATTEMPTS) {
			delete queue[batch.batchId];
			return false;
		}
		const delay = retryDelay ?? batchBackoff(attempts);
		current.attempts = attempts;
		current.nextAttemptAt = Date.now() + Math.max(MIN_ALARM_DELAY_MS, delay);
		queue[batch.batchId] = current;
		return true;
	});
}

function retryAfterDelay(response: Response): number | null {
	const value = response.headers.get("retry-after");
	if (!value) {
		return null;
	}
	const seconds = Number(value);
	if (Number.isFinite(seconds) && seconds >= 0) {
		return Math.min(MAX_RETRY_DELAY_MS, seconds * 1_000);
	}
	const date = Date.parse(value);
	return Number.isFinite(date)
		? Math.min(MAX_RETRY_DELAY_MS, Math.max(MIN_ALARM_DELAY_MS, date - Date.now()))
		: null;
}

async function sendBatchIngestion(
	message: BatchIngestMessage,
	previouslySkippedCount = 0,
	sourceTabId?: number,
): Promise<unknown> {
	const parsedPlatform = StorePlatformSchema.safeParse(message.platform);
	const parsedTelemetry =
		message.telemetry === undefined
			? undefined
			: BatchTelemetrySchema.safeParse(message.telemetry);
	if (
		!parsedPlatform.success ||
		!Array.isArray(message.items) ||
		message.items.length > 60 ||
		(parsedTelemetry !== undefined && !parsedTelemetry.success)
	) {
		if (import.meta.env.DEV) {
			console.warn("[Daam] Rejected invalid batch envelope.", {
				platformValid: parsedPlatform.success,
				itemCount: Array.isArray(message.items) ? message.items.length : null,
			});
		}
		return { errorCode: "BATCH_INGEST_INVALID", verdicts: {} };
	}

	const validItems: ProductIngestItem[] = [];
	const invalidItems: Array<{ index: number; issues: string[] }> = [];
	for (const [index, rawItem] of message.items.entries()) {
		const parsedItem = ProductIngestItemSchema.safeParse(rawItem);
		const data = parsedItem.success ? parsedItem.data : null;
		const priceValid =
			data !== null &&
			typeof data.dealPrice === "number" &&
			Number.isInteger(data.dealPrice) &&
			data.dealPrice > 0 &&
			(data.mrp === undefined ||
				data.mrp === null ||
				(data.mrp > 0 && data.dealPrice <= data.mrp * 1.05)) &&
			(data.couponDiscount === undefined ||
				data.couponDiscount === null ||
				data.couponDiscount <= data.dealPrice);
		if (!parsedItem.success || !priceValid) {
			invalidItems.push({
				index,
				issues: parsedItem.success
					? ["dealPrice, mrp, or couponDiscount failed batch price validation"]
					: parsedItem.error.issues.map(
							(issue) => `${issue.path.join(".")}: ${issue.message}`,
						),
			});
			continue;
		}
		validItems.push(parsedItem.data);
	}

	if (invalidItems.length > 0) {
		console.warn("[Daam] Dropped invalid batch items before queueing.", {
			items: invalidItems,
		});
	}
	if (validItems.length === 0 && !parsedTelemetry?.success) {
		return {
			ingestedCount: 0,
			skippedCount: invalidItems.length,
			verdicts: {},
		} satisfies BatchIngestResponse;
	}
	if (await isPlatformPostDisabled(parsedPlatform.data)) {
		if (message.batchId) {
			await removePendingBatch(message.batchId);
		}
		const productIds = Array.from(new Set(validItems.map((item) => item.productId)));
		const verdictsResult =
			productIds.length > 0
				? await getMiniVerdictsFromCacheOrApi({
						type: "GET_MINI_VERDICTS",
						platform: parsedPlatform.data,
						ids: productIds,
					})
				: { verdicts: {} };
		return {
			ingestedCount: 0,
			skippedCount: validItems.length + invalidItems.length,
			verdicts: verdictsResult.verdicts,
		} satisfies BatchIngestResponse;
	}
	const requestBody = {
		platform: parsedPlatform.data,
		items: validItems,
		...(parsedTelemetry?.success ? { telemetry: parsedTelemetry.data } : {}),
	};
	const parsedRequest = BatchIngestRequestSchema.safeParse(requestBody);
	if (!parsedRequest.success) {
		if (import.meta.env.DEV) {
			console.warn("[Daam] Rejected normalized batch.", {
				issues: parsedRequest.error.issues.map(
					(issue) => `${issue.path.join(".")}: ${issue.message}`,
				),
			});
		}
		return { errorCode: "BATCH_INGEST_INVALID", verdicts: {} };
	}

	const firstItem = parsedRequest.data.items[0];
	const source: PendingBatch["source"] =
		!firstItem || firstItem.source === "search"
			? "search"
			: firstItem.source === "carousel"
				? "carousel"
				: "pdp";
	const sourceLabel = source === "search" ? "search" : source === "carousel" ? "carousel" : "PDP";
	const batchId = message.batchId ?? crypto.randomUUID();
	const queuedAt = Date.now();
	const queueInfo = await updatePendingBatchQueue((queue) => {
		queue[batchId] ??= {
			batchId,
			platform: message.platform,
			items: parsedRequest.data.items,
			...(parsedRequest.data.telemetry
				? { telemetry: parsedRequest.data.telemetry }
				: {}),
			...(sourceTabId === undefined ? {} : { sourceTabId }),
			skippedCount: previouslySkippedCount + invalidItems.length,
			source,
			queuedAt,
			attempts: 0,
			nextAttemptAt: queuedAt,
		};
		return {
			skippedCount: queue[batchId]?.skippedCount ?? previouslySkippedCount + invalidItems.length,
			sourceTabId: queue[batchId]?.sourceTabId,
		};
	});
	const skippedCount = queueInfo.skippedCount;
	try {
		await setSyncStatus(
			"pushing",
			`Indexing ${parsedRequest.data.items.length} items from ${sourceLabel}`,
		);
		const response = await fetchWithTimeout(
			`${API_URL}/api/v1/ingest/batch`,
			{
				method: "POST",
				headers: await apiHeaders({
					"Content-Type": "application/json",
					[BATCH_ID_HEADER]: batchId,
				}),
				body: JSON.stringify(parsedRequest.data),
				keepalive: true,
			},
			BATCH_REQUEST_TIMEOUT_MS,
		);
		if (!response.ok) {
			logger.dataSendFailed();
			const batch = (await readPendingBatches())[batchId];
			if (
				response.status === 400 ||
				response.status === 413 ||
				response.status === 422 ||
				response.status === 415
			) {
				const details: unknown = await response.json().catch(() => null);
				console.warn("[Daam] Non-retryable batch rejection.", {
					status: response.status,
					details,
				});
				await removePendingBatch(batchId);
				await setSyncStatus("error", `Batch rejected (${response.status}); not retried`);
				return { errorCode: "BATCH_INGEST_REJECTED", verdicts: {} };
			}
			let willRetry = false;
			if (batch) {
				const retryDelay = retryAfterDelay(response);
				willRetry = await deferPendingBatch(batch, retryDelay ?? undefined);
				if (willRetry) {
					await scheduleRetry(
						Date.now() + (retryDelay ?? batchBackoff(batch.attempts + 1)),
					);
				}
			}
			await setSyncStatus(
				"error",
				willRetry
					? response.status === 429
						? "Rate limited; retrying"
						: `Batch sync error (${response.status}); retrying`
					: `Batch sync failed (${response.status}); retry limit reached`,
			);
			return { errorCode: "BATCH_INGEST_REJECTED", verdicts: {} };
		}

		const result = BatchIngestResponseSchema.safeParse(await response.json());
		if (!result.success) {
			logger.dataFetchFailed();
			await removePendingBatch(batchId);
			if (import.meta.env.DEV) {
				console.warn("[Daam] Discarded invalid batch response.", {
					issues: result.error.issues.map(
						(issue) => `${issue.path.join(".")}: ${issue.message}`,
					),
				});
			}
			await setSyncStatus("error", "Batch response was invalid");
			return { errorCode: "BATCH_INGEST_INVALID_RESPONSE", verdicts: {} };
		}

		await removePendingBatch(batchId);
		await requestScopedSnapshot(queueInfo.sourceTabId, result.data.requestedSnapshot);
		await setSyncStatus(
			"pushed",
			`Indexed ${result.data.ingestedCount} items from ${sourceLabel}`,
		);
		if (result.data.ingestedCount > 0) {
			try {
				await incrementUserContributions(result.data.ingestedCount);
			} catch {
				logger.contributionUpdateFailed();
			}
		}
		return {
			...result.data,
			skippedCount: result.data.skippedCount + skippedCount,
		} satisfies BatchIngestResponse;
	} catch (error) {
		if (import.meta.env.DEV) {
			console.warn("[Daam] Batch ingestion request failed.", error);
		}
		logger.dataSendFailed();
		const batch = (await readPendingBatches())[batchId];
		let willRetry = false;
		if (batch) {
			willRetry = await deferPendingBatch(batch);
			if (willRetry) {
				await scheduleRetry(Date.now() + batchBackoff(batch.attempts + 1));
			}
		}
		const message =
			error instanceof Error && error.name === "AbortError"
				? willRetry
					? "Batch sync timed out; retrying"
					: "Batch sync timed out; retry limit reached"
				: willRetry
					? "Batch sync failed; retrying"
					: "Batch sync failed; retry limit reached";
		await setSyncStatus("error", message);
		return { errorCode: "BATCH_INGEST_FAILED", verdicts: {} };
	}
}

async function flushPendingBatchQueue(): Promise<void> {
	const batches = await readPendingBatches();
	const activeBatches: PendingBatch[] = [];
	for (const batch of Object.values(batches)) {
		if (await isPlatformPostDisabled(batch.platform)) {
			await removePendingBatch(batch.batchId);
			continue;
		}
		activeBatches.push(batch);
	}
	const due = activeBatches
		.filter(
			(batch) => batch.attempts < BATCH_REQUEST_ATTEMPTS && batch.nextAttemptAt <= Date.now(),
		)
		.sort((left, right) => left.nextAttemptAt - right.nextAttemptAt)[0];
	if (!due) {
		return;
	}
	await sendBatchIngestion({
		type: "INGEST_BATCH",
		batchId: due.batchId,
		platform: due.platform,
		items: due.items,
		...(due.telemetry ? { telemetry: due.telemetry } : {}),
	}, due.skippedCount ?? 0, due.sourceTabId);
	await scheduleNextRetryFromQueues();
}

async function refreshSingleConfig(options: {
	url: string | undefined;
	cacheKey: string;
	ttlMs: number;
	isValidCache: (value: unknown) => boolean;
	isValidRemote: (value: unknown) => boolean;
	buildCacheEntry: (remote: unknown, etag?: string) => unknown;
	getEtag: (cached: unknown) => string | undefined;
	getFetchedAt: (cached: unknown) => number;
	refreshTimestamp: (cached: unknown, fetchedAt: number) => unknown;
}): Promise<void> {
	if (!options.url) {
		return;
	}
	let cached: unknown = null;
	try {
		const stored = await browser.storage.local.get(options.cacheKey);
		const candidate = stored[options.cacheKey];
		if (options.isValidCache(candidate)) {
			cached = candidate;
			const age = Date.now() - options.getFetchedAt(candidate);
			if (age >= 0 && age < options.ttlMs) {
				return;
			}
		}
	} catch {}

	try {
		const etag = cached ? options.getEtag(cached) : undefined;
		const response = await fetchWithTimeout(
			options.url,
			etag ? { headers: { "If-None-Match": etag } } : {},
			CONFIG_FETCH_TIMEOUT_MS,
		);
		if (response.status === 304 && cached) {
			await browser.storage.local.set({
				[options.cacheKey]: options.refreshTimestamp(cached, Date.now()),
			});
			return;
		}
		if (!response.ok) {
			return;
		}
		const remote: unknown = await response.json();
		if (!options.isValidRemote(remote)) {
			return;
		}
		const nextEtag = response.headers.get("etag") ?? undefined;
		await browser.storage.local.set({
			[options.cacheKey]: options.buildCacheEntry(remote, nextEtag),
		});
	} catch {}
}

async function refreshConfigsIfStale(): Promise<void> {
	if (configRefreshInFlight) {
		return configRefreshInFlight;
	}
	configRefreshInFlight = Promise.all([
		refreshSiteRegistryIfStale(API_URL),
		refreshSingleConfig({
			url: import.meta.env.WXT_SELECTORS_URL,
			cacheKey: SELECTORS_CACHE_KEY,
			ttlMs: SELECTORS_TTL_MS,
			isValidCache: isCachedSelectors,
			isValidRemote: isActiveSelectors,
			buildCacheEntry: (remote, etag) => ({
				selectors: remote,
				fetchedAt: Date.now(),
				...(etag ? { etag } : {}),
			}),
			getEtag: (cached) => (isCachedSelectors(cached) ? cached.etag : undefined),
			getFetchedAt: (cached) => (isCachedSelectors(cached) ? cached.fetchedAt : 0),
			refreshTimestamp: (cached, fetchedAt) =>
				isCachedSelectors(cached) ? { ...cached, fetchedAt } : cached,
		}),
		refreshSingleConfig({
			url: import.meta.env.WXT_EXCLUSIONS_URL,
			cacheKey: EXCLUSIONS_CACHE_KEY,
			ttlMs: EXCLUSIONS_TTL_MS,
			isValidCache: isCachedExclusions,
			isValidRemote: isExclusionsConfig,
			buildCacheEntry: (remote, etag) => ({
				config: remote,
				fetchedAt: Date.now(),
				...(etag ? { etag } : {}),
			}),
			getEtag: (cached) => (isCachedExclusions(cached) ? cached.etag : undefined),
			getFetchedAt: (cached) => (isCachedExclusions(cached) ? cached.fetchedAt : 0),
			refreshTimestamp: (cached, fetchedAt) =>
				isCachedExclusions(cached) ? { ...cached, fetchedAt } : cached,
		}),
	])
		.then(() => {
			invalidateConfigMemoryCache();
		})
		.finally(() => {
			configRefreshInFlight = null;
		});
	return configRefreshInFlight;
}

function cacheMiniVerdict(key: string, verdict: MiniVerdict, expiresAt: number): void {
	if (miniVerdictCache.size >= MAX_MINI_VERDICT_CACHE_SIZE) {
		const oldestKey = miniVerdictCache.keys().next().value;
		if (oldestKey) {
			miniVerdictCache.delete(oldestKey);
		}
	}
	miniVerdictCache.set(key, { verdict, expiresAt });
}

async function getMiniVerdictsFromCacheOrApi(
	message: GetMiniVerdictsMessage,
): Promise<{ verdicts: Record<string, MiniVerdict> }> {
	const parsedPlatform = StorePlatformSchema.safeParse(message.platform);
	if (!parsedPlatform.success || !Array.isArray(message.ids)) {
		return { verdicts: {} };
	}
	const parsedLocationKey =
		message.locationKey === undefined
			? null
			: LocationKeySchema.safeParse(message.locationKey);
	const locationKey =
		parsedLocationKey && parsedLocationKey.success ? parsedLocationKey.data : undefined;

	const sortedUniqueIds = [
		...new Set(
			message.ids
				.map((id) => id.trim())
				.filter((id) => id.length > 0 && id.length <= 128),
		),
	].sort();
	if (sortedUniqueIds.length === 0) {
		return { verdicts: {} };
	}

	const now = Date.now();
	const verdicts: Record<string, MiniVerdict> = {};
	const missingIds: string[] = [];
	const cachePrefix = `${parsedPlatform.data}:${locationKey ?? ""}:`;

	for (const id of sortedUniqueIds) {
		const cached = miniVerdictCache.get(`${cachePrefix}${id}`);
		if (cached && cached.expiresAt > now) {
			verdicts[id] = cached.verdict;
		} else {
			if (cached) {
				miniVerdictCache.delete(`${cachePrefix}${id}`);
			}
			missingIds.push(id);
		}
	}

	for (let offset = 0; offset < missingIds.length; offset += 20) {
		const chunk = missingIds.slice(offset, offset + 20);
		const params = new URLSearchParams({
			platform: parsedPlatform.data,
			ids: chunk.join(","),
		});
		if (locationKey) {
			params.set("locationKey", locationKey);
		}
		try {
			const response = await fetchWithTimeout(
				`${API_URL}/api/v1/products/verdicts?${params.toString()}`,
				{ headers: await apiHeaders() },
			);
			if (!response.ok) {
				continue;
			}
			const parsed = BatchVerdictsResponseSchema.safeParse(await response.json());
			if (!parsed.success) {
				continue;
			}
			const expiresAt = Date.now() + MINI_VERDICT_CACHE_TTL_MS;
			for (const [id, verdict] of Object.entries(parsed.data.verdicts)) {
				verdicts[id] = verdict;
				cacheMiniVerdict(`${cachePrefix}${id}`, verdict, expiresAt);
			}
		} catch {
			// Never block or throw on fast read lane failures.
		}
	}

	return { verdicts };
}

async function handleRuntimeMessage(
	message: DaamRuntimeMessage,
	sender: { tab?: { id?: number } },
): Promise<unknown> {
	if (import.meta.env.DEV && message.type === "DEV_SNAPSHOT_SEND") {
		return forwardDevSnapshot("snapshot", message.payload);
	}
	if (import.meta.env.DEV && message.type === "DEV_SNAPSHOT_RESOLVE") {
		return forwardDevSnapshot("resolve", {
			issueId: message.issueId,
			sessionId: message.sessionId,
		});
	}
	if (message.type === "GET_MINI_VERDICTS") {
		return getMiniVerdictsFromCacheOrApi(message);
	}
	if (message.type === "INGEST_BATCH") {
		return sendBatchIngestion(message, 0, sender.tab?.id);
	}
	if (message.type === "SELF_HEAL_SNAPSHOT") {
		return sendSelfHealSnapshot(message.payload);
	}
	if (message.type === "FETCH_GLOBAL_STATS") {
		return fetchGlobalStats();
	}
	if (message.type === "INSPECT_ACTIVE_TAB") {
		return getActiveDiagnostic(false);
	}
	if (message.type === "TRIGGER_MANUAL_FETCH") {
		return getActiveDiagnostic(true);
	}
	if (message.type === "FETCH_PRODUCT_INTELLIGENCE") {
		const endpoint =
			`${API_URL}/api/v1/product/` +
			`${encodeURIComponent(message.platform)}/` +
			`${encodeURIComponent(message.productId)}`;

		const controller = new AbortController();
		intelligenceRequests.set(message.requestId, controller);
		try {
			const response = await fetchWithTimeout(endpoint, {
				signal: controller.signal,
			});
			if (response.status === 404) {
				return null;
			}
			if (!response.ok) {
				logger.dataFetchFailed();
				return {
					errorCode: "PRODUCT_FETCH_REJECTED",
					reason: `Price history request failed with status ${response.status}.`,
				};
			}

			const result: unknown = await response.json();
			if (!isProductIntelligenceResponse(result)) {
				logger.dataFetchFailed();
				return {
					errorCode: "PRODUCT_FETCH_INVALID",
					reason: "The price history response was invalid.",
				};
			}

			return result satisfies ProductIntelligenceResponse;
		} catch {
			if (!controller.signal.aborted) {
				logger.dataFetchFailed();
				return {
					errorCode: "PRODUCT_FETCH_FAILED",
					reason: "Could not reach the price history service within 12 seconds.",
				};
			}
			return null;
		} finally {
			if (intelligenceRequests.get(message.requestId) === controller) {
				intelligenceRequests.delete(message.requestId);
			}
		}
	}
	if (message.type === "GET_POST_PREFS") {
		const [disabledPlatforms, disabledChipPlatforms] = await Promise.all([
			getDisabledPostPlatforms(),
			getDisabledChipPlatforms(),
		]);
		return { disabledPlatforms, disabledChipPlatforms };
	}
	if (message.type === "SET_POST_PREFS") {
		const disabledPlatforms = await setDisabledPostPlatforms(message.disabledPlatforms);
		const disabledChipPlatforms =
			message.disabledChipPlatforms !== undefined
				? await setDisabledChipPlatforms(message.disabledChipPlatforms)
				: await getDisabledChipPlatforms();
		await purgeDisabledQueues(disabledPlatforms);
		return { disabledPlatforms, disabledChipPlatforms };
	}
	if (message.type === "INGEST") {
		return enqueueIngestion(message.payload);
	}
	return undefined;
}

function registerUninstallUrl(): void {
	if (!/^https?:\/\//i.test(WEB_URL)) return;
	try {
		const version = browser.runtime.getManifest().version;
		const url = `${WEB_URL}/ext/uninstall?v=${encodeURIComponent(version)}`;
		void browser.runtime.setUninstallURL(url).catch(() => {});
	} catch {
		// Non-fatal in environments without setUninstallURL.
	}
}

async function openWelcomeOnceOnInstall(): Promise<void> {
	if (!/^https?:\/\//i.test(WEB_URL)) return;
	try {
		const stored = await browser.storage.local.get(WELCOME_SHOWN_KEY);
		if (stored[WELCOME_SHOWN_KEY]) return;
		await browser.storage.local.set({ [WELCOME_SHOWN_KEY]: true });
		const version = browser.runtime.getManifest().version;
		await browser.tabs.create({
			url: `${WEB_URL}/ext/welcome?v=${encodeURIComponent(version)}`,
		});
	} catch {
		// Non-fatal: never block extension installation if tab creation fails.
	}
}

async function injectWebBridgeIntoOpenDaamTabs(): Promise<void> {
	if (!/^https?:\/\//i.test(WEB_URL)) return;
	try {
		const parsed = new URL(WEB_URL);
		const urlPatterns =
			parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1"
				? ["http://localhost/*", "http://127.0.0.1/*"]
				: [`${parsed.origin}/*`];
		const tabs = await browser.tabs.query({ url: urlPatterns });
		for (const tab of tabs) {
			if (typeof tab.id !== "number") continue;
			await browser.scripting
				.executeScript({
					target: { tabId: tab.id },
					files: ["/content-scripts/web-bridge.js"],
				})
				.catch(() => {});
		}
	} catch {
		// Non-fatal: never block startup/install if scripting injection is unavailable.
	}
}

export default defineBackground(() => {
	registerUninstallUrl();
	void injectWebBridgeIntoOpenDaamTabs();
	browser.alarms.onAlarm.addListener((alarm) => {
		if (alarm.name === RETRY_ALARM) {
			void flushPendingIngestions();
			void flushPendingBatchQueue();
		} else if (alarm.name === CONFIG_REFRESH_ALARM) {
			void refreshConfigsIfStale();
		}
	});
	browser.tabs.onRemoved.addListener((tabId) => {
		tabDiagnosticCache.delete(tabId);
	});
	browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
		if (typeof changeInfo.url === "string") {
			const cached = tabDiagnosticCache.get(tabId);
			if (cached && cached.url !== changeInfo.url) {
				tabDiagnosticCache.delete(tabId);
			}
		}
	});
	browser.runtime.onStartup.addListener(() => {
		registerUninstallUrl();
		void injectWebBridgeIntoOpenDaamTabs();
		void refreshConfigsIfStale();
		void browser.alarms.create(CONFIG_REFRESH_ALARM, { periodInMinutes: 12 * 60 });
		void scheduleRetry(Date.now() + MIN_ALARM_DELAY_MS);
	});
	browser.runtime.onInstalled.addListener((details) => {
		registerUninstallUrl();
		void injectWebBridgeIntoOpenDaamTabs();
		void getInstallId().catch(() => logger.dataSendFailed());
		void refreshConfigsIfStale();
		void browser.alarms.create(CONFIG_REFRESH_ALARM, { periodInMinutes: 12 * 60 });
		void scheduleRetry(Date.now() + MIN_ALARM_DELAY_MS);
		if (details.reason === "install") {
			void openWelcomeOnceOnInstall();
		}
	});

	// Use the classic synchronous MV3 sendResponse + return true pattern so every
	// Chromium version keeps the message port open cleanly without async-listener quirks.
	browser.runtime.onMessage.addListener((rawMessage: unknown, sender, sendResponse) => {
		if (
			typeof rawMessage !== "object" ||
			rawMessage === null ||
			!("type" in rawMessage) ||
			typeof (rawMessage as { type?: unknown }).type !== "string"
		) {
			return false;
		}
		const message = rawMessage as DaamRuntimeMessage;
		if (message.type === "CANCEL_PRODUCT_INTELLIGENCE") {
			intelligenceRequests.get(message.requestId)?.abort();
			return false;
		}
		if (message.type === "REPORT_TAB_DIAGNOSTIC") {
			if (isPageDiagnostic(message.diagnostic)) {
				cacheTabDiagnostic(sender.tab?.id, message.diagnostic);
			}
			return false;
		}
		if (message.type === "REFRESH_CONFIG_IF_STALE") {
			void refreshConfigsIfStale();
			try {
				sendResponse({ ok: true });
			} catch {
				// Sender tab or popup may already be closed.
			}
			return false;
		}
		const isAsyncMessage =
			(import.meta.env.DEV &&
				(message.type === "DEV_SNAPSHOT_SEND" ||
					message.type === "DEV_SNAPSHOT_RESOLVE")) ||
			message.type === "GET_MINI_VERDICTS" ||
			message.type === "INGEST_BATCH" ||
			message.type === "SELF_HEAL_SNAPSHOT" ||
			message.type === "FETCH_GLOBAL_STATS" ||
			message.type === "INSPECT_ACTIVE_TAB" ||
			message.type === "TRIGGER_MANUAL_FETCH" ||
			message.type === "FETCH_PRODUCT_INTELLIGENCE" ||
			message.type === "GET_POST_PREFS" ||
			message.type === "SET_POST_PREFS" ||
			message.type === "INGEST";
		if (!isAsyncMessage) {
			return false;
		}
		void handleRuntimeMessage(message, sender).then(
			(result) => {
				try {
					sendResponse(result);
				} catch {
					// Sender tab or popup may already be closed.
				}
			},
			(error: unknown) => {
				if (import.meta.env.DEV) {
					console.warn("[Daam] Runtime message handler error:", error);
				}
				try {
					sendResponse(undefined);
				} catch {
					// Sender tab or popup may already be closed.
				}
			},
		);
		return true;
	});
});
