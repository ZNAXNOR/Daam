import { ExclusionsConfigSchema } from "@daam/contracts";
import type { ExclusionsConfig as ParsedExclusionsConfig } from "@daam/contracts";
import bundledExclusions from "./exclusions.json";

export const EXCLUSIONS_CACHE_KEY = "daam_exclusions_cache";
export const EXCLUSIONS_TTL_MS = 24 * 60 * 60 * 1000;

export type ExclusionsConfig = ParsedExclusionsConfig;

export interface CachedExclusions {
	config: ExclusionsConfig;
	fetchedAt: number;
	etag?: string;
}

export const BUNDLED_EXCLUSIONS = ExclusionsConfigSchema.parse(bundledExclusions);

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

export function isExclusionsConfig(value: unknown): value is ExclusionsConfig {
	return ExclusionsConfigSchema.safeParse(value).success;
}

export function isCachedExclusions(value: unknown): value is CachedExclusions {
	return (
		isRecord(value) &&
		typeof value.fetchedAt === "number" &&
		Number.isFinite(value.fetchedAt) &&
		(value.etag === undefined || typeof value.etag === "string") &&
		isExclusionsConfig(value.config)
	);
}

export function isExcludedUrl(url: string, config: ExclusionsConfig): boolean {
	let parsedUrl: URL;
	try {
		parsedUrl = new URL(url);
	} catch {
		return true;
	}

	if (config.globalProtocols.includes(parsedUrl.protocol)) {
		return true;
	}

	for (const [domain, rules] of Object.entries(config.domains)) {
		if (parsedUrl.hostname !== domain && !parsedUrl.hostname.endsWith(`.${domain}`)) {
			continue;
		}
		if (
			rules.exactPaths.includes(parsedUrl.pathname) ||
			rules.pathPrefixes.some((prefix) => parsedUrl.pathname.startsWith(prefix))
		) {
			return true;
		}
	}

	return false;
}

/**
 * Reads exclusions from `chrome.storage.local` with immediate fallback to bundled JSON.
 * Remote refreshes are handled asynchronously in the background service worker.
 */
export async function loadExclusions(): Promise<ExclusionsConfig> {
	try {
		const stored = await browser.storage.local.get(EXCLUSIONS_CACHE_KEY);
		const cached = stored[EXCLUSIONS_CACHE_KEY];
		if (isCachedExclusions(cached)) {
			return cached.config;
		}
	} catch {}

	return BUNDLED_EXCLUSIONS;
}
