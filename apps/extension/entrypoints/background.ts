import type {
	BatchIngestResponse,
	ExtractorReportRequest,
	ProductIntelligenceResponse,
	ProductPayload,
	ProductIngestItem,
	StatsResponse,
	StorePlatform,
} from "@daam/contracts";
import {
	BatchIngestRequestSchema,
	BatchIngestResponseSchema,
	isExtractorReportResponse,
	isProductIntelligenceResponse,
} from "@daam/contracts";
import bundledExclusions from "../src/config/exclusions.json";
import { loadExclusions, isExcludedUrl } from "../src/config/exclusionLoader";
import { loadSelectors } from "../src/config/selectorLoader";
import {
	isAmazonDiscoveryPage,
	isAmazonListingPage,
	isPageDiagnostic,
	type PageDiagnostic,
} from "../src/diagnostics";
import type { BatchIngestMessage } from "../src/harvesting/messages";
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

type DaamRuntimeMessage =
	| ProductMessage
	| BatchIngestMessage
	| FetchGlobalStatsMessage
	| FetchProductIntelligenceMessage
	| CancelProductIntelligenceMessage
	| InspectActiveTabMessage
	| TriggerManualFetchMessage;

const DEBOUNCE_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 12_000;
const BATCH_REQUEST_TIMEOUT_MS = 30_000;
const REQUEST_ATTEMPTS = 3;
const RETRY_ALARM = "daam-ingestion-retry";
const PENDING_QUEUE_KEY = "daam_pending_queue";
const PENDING_BATCH_QUEUE_KEY = "daam_pending_batches";
const BATCH_REQUEST_ATTEMPTS = 5;
const MIN_ALARM_DELAY_MS = 30_000;
const MAX_RETRY_DELAY_MS = 5 * 60 * 1000;
const API_URL = (import.meta.env.WXT_API_URL ?? "http://localhost:3000").replace(/\/$/, "");
const SELECTOR_VERSION = "bundled-v1";
const USER_CONTRIBUTIONS_KEY = "daam_user_contributions";

const PLATFORM_DOMAINS: Partial<Record<StorePlatform, string>> = {
	amazon_in: "amazon.in",
	amazon_com: "amazon.com",
	amazon_uk: "amazon.co.uk",
	amazon_de: "amazon.de",
	amazon_ca: "amazon.ca",
	amazon_jp: "amazon.co.jp",
	amazon_au: "amazon.com.au",
	flipkart: "flipkart.com",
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
	source: "pdp" | "search" | "carousel";
	queuedAt: number;
	attempts: number;
	nextAttemptAt: number;
}

const inFlightIngestions = new Map<string, Promise<unknown>>();
const intelligenceRequests = new Map<string, AbortController>();
const activeReports = new Map<string, Promise<PageDiagnostic>>();
let pendingFlush: Promise<void> | null = null;
let contributionUpdates = Promise.resolve();
let pendingQueueUpdates = Promise.resolve();
let pendingBatchQueueUpdates = Promise.resolve();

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

async function fetchGlobalStats(): Promise<StatsResponse | null> {
	try {
		const response = await fetchWithTimeout(`${API_URL}/api/v1/stats`);
		if (!response.ok) {
			return null;
		}
		const result: unknown = await response.json();
		return isStatsResponse(result) ? result : null;
	} catch {
		return null;
	}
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
		const body = await response.arrayBuffer();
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
		typeof batch.platform === "string" &&
		Array.isArray(batch.items) &&
		batch.items.length > 0 &&
		batch.items.length <= 20 &&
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
		const next = {
			...item,
			attempts,
			nextAttemptAt:
				attempts < REQUEST_ATTEMPTS ? Date.now() + retryDelay : Number.MAX_SAFE_INTEGER,
		};
		queue[key] = next;
		return { willRetry: attempts < REQUEST_ATTEMPTS, nextAttemptAt: next.nextAttemptAt };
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
				headers: { "Content-Type": "application/json" },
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

		if (!response.ok) {
			if (isRetryableStatus(response.status)) {
				const willRetry = await deferIngestion(key, item);
				await setSyncStatus(
					"error",
					willRetry ? "API unavailable; retrying" : "Sync retry limit reached",
				);
			} else {
				await removePendingIfCurrent(key, item);
				await setSyncStatus("error", `Sync error (${response.status})`);
			}
			logger.dataSendFailed();
			return {
				success: false,
				status: response.status,
				errorCode: "INGEST_REJECTED",
				reason: `Ingestion failed with status ${response.status}.`,
			};
		}

		const result = (await response.json()) as {
			success: boolean;
			action: string;
			productId: string;
		};
		if (result.success && result.action === "INSERTED_PRICE_CHANGE") {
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
		return result;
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

async function enqueueIngestion(payload: ProductPayload): Promise<unknown> {
	const key = pendingKey(payload);
	const lastSentKey = `daam:last-sent:${payload.platform}:${payload.productId}`;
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
			payload,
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
			if (value.attempts < REQUEST_ATTEMPTS && value.nextAttemptAt <= Date.now()) {
				await processPendingIngestion(key, value);
			}
		}

		const remaining = Object.values(await readPendingQueue());
		const nextRetry = remaining
			.filter((item) => item.attempts < REQUEST_ATTEMPTS)
			.map((item) => item.nextAttemptAt)
			.filter((time) => Number.isFinite(time))
			.sort((left, right) => left - right)[0];
		if (nextRetry === undefined) {
			await browser.alarms.clear(RETRY_ALARM);
		} else {
			await scheduleRetry(nextRetry);
		}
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
	for (const platform of Object.keys(selectorGroups) as StorePlatform[]) {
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
		if (platform === "amazon_in" && isAmazonDiscoveryPage(parsed)) {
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

	const request: ExtractorReportRequest = {
		platform: diagnostic.platform,
		...(diagnostic.asin ? { asin: diagnostic.asin } : {}),
		url: reportPageUrl(diagnostic.url),
		failureReason: diagnostic.failureReason ?? "Price extraction failed.",
		selectorVersion: SELECTOR_VERSION,
		domHints: diagnostic.domHints,
	};
	const reportTask = (async (): Promise<PageDiagnostic> => {
		let issue: PageDiagnostic["issue"] = { status: "failed" };
		try {
			const response = await fetchWithTimeout(`${API_URL}/api/v1/report`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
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
	const exclusions = await loadExclusions();
	if (isExcludedUrl(tab.url, exclusions) && !isAmazonListingPage(parsedUrl)) {
		return {
			state: "excluded",
			url: tab.url,
			hostname: parsedUrl.hostname,
			domHints: [],
		};
	}
	const selectorGroups = await loadSelectors();
	const platform = platformForUrl(parsedUrl, selectorGroups);
	const fallback = classifyUrl(tab.url, platform ?? undefined);
	if (!platform) {
		return fallback;
	}

	try {
		const response: unknown = await browser.tabs.sendMessage(tab.id, {
			type: forceFetch ? "RUN_MANUAL_FETCH" : "READ_PAGE_DIAGNOSTIC",
		});
		if (isPageDiagnostic(response)) {
			return reportFailedProduct(tab.id, response);
		}
	} catch {
		// Pages without a matching content script are classified from the URL below.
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

async function deferPendingBatch(batch: PendingBatch, retryDelay?: number): Promise<boolean> {
	return updatePendingBatchQueue((queue) => {
		const current = queue[batch.batchId];
		if (!current) {
			return false;
		}
		const attempts = current.attempts + 1;
		if (attempts >= BATCH_REQUEST_ATTEMPTS) {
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

async function sendBatchIngestion(message: BatchIngestMessage): Promise<unknown> {
	const parsedRequest = BatchIngestRequestSchema.safeParse({
		platform: message.platform,
		items: message.items,
	});
	if (!parsedRequest.success) {
		return { errorCode: "BATCH_INGEST_INVALID", verdicts: {} };
	}

	const source: PendingBatch["source"] =
		parsedRequest.data.items[0]?.source === "search"
			? "search"
			: parsedRequest.data.items[0]?.source === "carousel"
				? "carousel"
				: "pdp";
	const sourceLabel = source === "search" ? "search" : source === "carousel" ? "carousel" : "PDP";
	const batchId = message.batchId ?? crypto.randomUUID();
	const queuedAt = Date.now();
	await updatePendingBatchQueue((queue) => {
		queue[batchId] ??= {
			batchId,
			platform: message.platform,
			items: parsedRequest.data.items,
			source,
			queuedAt,
			attempts: 0,
			nextAttemptAt: queuedAt,
		};
	});
	try {
		await setSyncStatus(
			"pushing",
			`Indexing ${parsedRequest.data.items.length} items from ${sourceLabel}`,
		);
		const response = await fetchWithTimeout(
			`${API_URL}/api/v1/ingest/batch`,
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-Daam-Batch-Id": batchId,
				},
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
				await removePendingBatch(batchId);
				await setSyncStatus("error", `Batch rejected (${response.status})`);
				return { errorCode: "BATCH_INGEST_REJECTED", verdicts: {} };
			}
			if (batch) {
				const retryDelay = retryAfterDelay(response);
				const willRetry = await deferPendingBatch(batch, retryDelay ?? undefined);
				if (willRetry) {
					await scheduleRetry(
						Date.now() + (retryDelay ?? batchBackoff(batch.attempts + 1)),
					);
				}
			}
			await setSyncStatus(
				"error",
				response.status === 429
					? "Rate limited; retrying"
					: `Batch sync error (${response.status})`,
			);
			return { errorCode: "BATCH_INGEST_REJECTED", verdicts: {} };
		}

		const result = BatchIngestResponseSchema.safeParse(await response.json());
		if (!result.success) {
			logger.dataFetchFailed();
			await setSyncStatus("error", "Batch response was invalid");
			return { errorCode: "BATCH_INGEST_INVALID_RESPONSE", verdicts: {} };
		}

		await removePendingBatch(batchId);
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
		return result.data satisfies BatchIngestResponse;
	} catch (error) {
		if (import.meta.env.DEV) {
			console.warn("[Daam] Batch ingestion request failed.", error);
		}
		logger.dataSendFailed();
		const batch = (await readPendingBatches())[batchId];
		if (batch) {
			const willRetry = await deferPendingBatch(batch);
			if (willRetry) {
				await scheduleRetry(Date.now() + batchBackoff(batch.attempts + 1));
			}
		}
		const message =
			error instanceof Error && error.name === "AbortError"
				? "Batch sync timed out; retrying"
				: "Batch sync failed; retrying";
		await setSyncStatus("error", message);
		return { errorCode: "BATCH_INGEST_FAILED", verdicts: {} };
	}
}

async function flushPendingBatchQueue(): Promise<void> {
	const batches = await readPendingBatches();
	const due = Object.values(batches)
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
	});
}

export default defineBackground(() => {
	browser.alarms.onAlarm.addListener((alarm) => {
		if (alarm.name === RETRY_ALARM) {
			void flushPendingIngestions();
			void flushPendingBatchQueue();
		}
	});
	browser.runtime.onStartup.addListener(() => {
		void scheduleRetry(Date.now() + MIN_ALARM_DELAY_MS);
	});
	browser.runtime.onInstalled.addListener(() => {
		void scheduleRetry(Date.now() + MIN_ALARM_DELAY_MS);
	});

	browser.runtime.onMessage.addListener(async (message: DaamRuntimeMessage) => {
		if (message.type === "INGEST_BATCH") {
			return sendBatchIngestion(message);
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

		if (message.type === "CANCEL_PRODUCT_INTELLIGENCE") {
			intelligenceRequests.get(message.requestId)?.abort();
			return;
		}

		if (message.type === "FETCH_PRODUCT_INTELLIGENCE") {
			const endpoint =
				`${API_URL}/api/v1/product/` +
				`${encodeURIComponent(message.platform)}/` +
				`${encodeURIComponent(message.productId)}`;

			const controller = new AbortController();
			intelligenceRequests.set(message.requestId, controller);
			try {
				const response = await fetchWithTimeout(endpoint, { signal: controller.signal });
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

		if (message.type !== "INGEST") {
			return;
		}

		return enqueueIngestion(message.payload);
	});
});
