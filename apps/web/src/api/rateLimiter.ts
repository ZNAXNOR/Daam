import { INSTALL_ID_HEADER, InstallIdSchema } from "@daam/contracts";

const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 60;
const MAX_IP_REQUESTS_PER_WINDOW = 300;
const REPORT_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const MAX_REPORT_REQUESTS_PER_WINDOW = 5;
const MAX_REPORT_IP_REQUESTS_PER_WINDOW = 30;
const PRUNE_INTERVAL_MS = 5 * 60 * 1000;
const MAX_RATE_LIMIT_KEYS = 20_000;
const requestsByKey = new Map<string, { timestamps: number[]; windowMs: number }>();
let lastPrunedAt = 0;

interface RateLimitOptions {
	windowMs?: number;
	maxRequests?: number;
	ipWindowMs?: number;
	maxIpRequests?: number;
	scope?: string;
}

function getClientIp(request: Request): string {
	return (
		request.headers.get("cf-connecting-ip")?.trim() ||
		request.headers.get("x-real-ip")?.trim() ||
		request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
		"unknown"
	);
}

function pruneExpiredRequests(now: number): void {
	if (now - lastPrunedAt < PRUNE_INTERVAL_MS && requestsByKey.size <= MAX_RATE_LIMIT_KEYS) {
		return;
	}
	lastPrunedAt = now;
	for (const [key, requestWindow] of requestsByKey) {
		const active = requestWindow.timestamps.filter(
			(timestamp) => now - timestamp < requestWindow.windowMs,
		);
		if (active.length === 0) {
			requestsByKey.delete(key);
		} else {
			requestWindow.timestamps = active;
		}
	}
	while (requestsByKey.size > MAX_RATE_LIMIT_KEYS) {
		const oldestKey = requestsByKey.keys().next().value;
		if (!oldestKey) break;
		requestsByKey.delete(oldestKey);
	}
}

export function isRateLimited(request: Request, options: RateLimitOptions = {}): boolean {
	const scope = options.scope ?? "ingest";
	const windowMs = options.windowMs ?? RATE_LIMIT_WINDOW_MS;
	const maxRequests = options.maxRequests ?? MAX_REQUESTS_PER_WINDOW;
	const ipWindowMs = options.ipWindowMs ?? RATE_LIMIT_WINDOW_MS;
	const maxIpRequests = options.maxIpRequests ?? MAX_IP_REQUESTS_PER_WINDOW;
	const ipAddress = getClientIp(request);
	const parsedInstallId = InstallIdSchema.safeParse(request.headers.get(INSTALL_ID_HEADER));
	const identity = parsedInstallId.success ? `${ipAddress}:${parsedInstallId.data}` : ipAddress;
	const identityKey = `${scope}:identity:${identity}`;
	const ipKey = `${scope}:ip:${ipAddress}`;
	const now = Date.now();

	pruneExpiredRequests(now);
	const recentIdentityRequests = (requestsByKey.get(identityKey)?.timestamps ?? []).filter(
		(timestamp) => now - timestamp < windowMs,
	);
	const recentIpRequests = (requestsByKey.get(ipKey)?.timestamps ?? []).filter(
		(timestamp) => now - timestamp < ipWindowMs,
	);

	if (
		recentIdentityRequests.length >= maxRequests ||
		recentIpRequests.length >= maxIpRequests
	) {
		requestsByKey.set(identityKey, { timestamps: recentIdentityRequests, windowMs });
		requestsByKey.set(ipKey, { timestamps: recentIpRequests, windowMs: ipWindowMs });
		return true;
	}

	recentIdentityRequests.push(now);
	recentIpRequests.push(now);
	requestsByKey.set(identityKey, { timestamps: recentIdentityRequests, windowMs });
	requestsByKey.set(ipKey, { timestamps: recentIpRequests, windowMs: ipWindowMs });

	if (requestsByKey.size > MAX_RATE_LIMIT_KEYS) {
		pruneExpiredRequests(now);
	}
	return false;
}

export function isReportRateLimited(request: Request): boolean {
	return isRateLimited(request, {
		scope: "report",
		windowMs: REPORT_RATE_LIMIT_WINDOW_MS,
		maxRequests: MAX_REPORT_REQUESTS_PER_WINDOW,
		ipWindowMs: REPORT_RATE_LIMIT_WINDOW_MS,
		maxIpRequests: MAX_REPORT_IP_REQUESTS_PER_WINDOW,
	});
}
