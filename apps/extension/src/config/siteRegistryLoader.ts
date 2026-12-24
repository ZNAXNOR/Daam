import {
	SiteConfigSchema,
	SiteRegistrySchema,
	type MarketplaceVertical,
	type SiteConfig,
	type SiteRegistry,
	type SiteSubStoreRule,
	type StorePlatform,
} from "@daam/contracts";
import { BUNDLED_SITE_CONFIGS, BUNDLED_SITE_REGISTRY } from "@daam/site-configs";

export const SITE_REGISTRY_CACHE_KEY = "daam_site_registry_cache";
export const SITE_CONFIG_CACHE_PREFIX = "daam_site_config_";
export const SITE_REGISTRY_TTL_MS = 6 * 60 * 60 * 1000;

interface CachedSiteRegistry {
	registry: SiteRegistry;
	fetchedAt: number;
	etag?: string;
}

interface CachedSiteConfig {
	config: SiteConfig;
	sha256: string;
	fetchedAt: number;
}

export interface SubStoreContext {
	platform: StorePlatform;
	vertical: MarketplaceVertical;
	subStore?: string;
}

let memoryRegistry: SiteRegistry = BUNDLED_SITE_REGISTRY;
const memorySiteConfigs = new Map<string, { config: SiteConfig; sha256: string }>(
	Object.entries(BUNDLED_SITE_CONFIGS).map(([key, config]) => [
		key,
		{
			config,
			sha256: BUNDLED_SITE_REGISTRY.sites[key]?.sha256 ?? "",
		},
	]),
);

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeCompileRegex(pattern: string): RegExp | null {
	try {
		return new RegExp(pattern, "i");
	} catch {
		return null;
	}
}

function ruleMatches(
	rule: SiteSubStoreRule,
	url: URL,
	breadcrumbs: readonly string[],
): boolean {
	let hasAnySignal = false;

	if (rule.hostPattern) {
		hasAnySignal = true;
		const re = safeCompileRegex(rule.hostPattern);
		if (re?.test(url.hostname)) {
			return true;
		}
	}

	if (rule.pathPattern) {
		hasAnySignal = true;
		const re = safeCompileRegex(rule.pathPattern);
		if (re?.test(url.pathname)) {
			return true;
		}
	}

	if (rule.queryKey) {
		hasAnySignal = true;
		const queryValue = url.searchParams.get(rule.queryKey);
		if (queryValue !== null) {
			if (!rule.queryValuePattern) {
				return true;
			}
			const re = safeCompileRegex(rule.queryValuePattern);
			if (re?.test(queryValue)) {
				return true;
			}
		}
	}

	if (rule.breadcrumbKeywords && rule.breadcrumbKeywords.length > 0) {
		hasAnySignal = true;
		const normalizedCrumbs = breadcrumbs.map((crumb) => crumb.trim().toLowerCase());
		for (const keyword of rule.breadcrumbKeywords) {
			const lowerKeyword = keyword.toLowerCase();
			if (normalizedCrumbs.some((crumb) => crumb.includes(lowerKeyword))) {
				return true;
			}
		}
	}

	return !hasAnySignal ? false : false;
}

export function resolveSubStoreContext(
	siteConfig: SiteConfig,
	url: URL,
	breadcrumbs: readonly string[] = [],
): SubStoreContext {
	for (const rule of siteConfig.subStoreRules) {
		if (ruleMatches(rule, url, breadcrumbs)) {
			return {
				platform: rule.platformOverride ?? siteConfig.defaultPlatform,
				vertical: rule.verticalOverride ?? siteConfig.defaultVertical,
				subStore: rule.tag,
			};
		}
	}
	return {
		platform: siteConfig.defaultPlatform,
		vertical: siteConfig.defaultVertical,
	};
}

export function getInMemorySiteRegistry(): SiteRegistry {
	return memoryRegistry;
}

export function getInMemorySiteConfig(siteKey: string): SiteConfig | null {
	return memorySiteConfigs.get(siteKey)?.config ?? BUNDLED_SITE_CONFIGS[siteKey] ?? null;
}

export function findSiteKeyForHostname(
	hostname: string,
	registry: SiteRegistry = memoryRegistry,
): string | null {
	const lower = hostname.toLowerCase();
	for (const [siteKey, entry] of Object.entries(registry.sites)) {
		if (!entry.enabled) {
			continue;
		}
		if (
			entry.domains.some(
				(domain) => lower === domain.toLowerCase() || lower.endsWith(`.${domain.toLowerCase()}`),
			)
		) {
			return siteKey;
		}
	}
	return null;
}

function isCachedSiteRegistry(value: unknown): value is CachedSiteRegistry {
	return (
		isRecord(value) &&
		typeof value.fetchedAt === "number" &&
		Number.isFinite(value.fetchedAt) &&
		(value.etag === undefined || typeof value.etag === "string") &&
		SiteRegistrySchema.safeParse(value.registry).success
	);
}

function isCachedSiteConfig(value: unknown): value is CachedSiteConfig {
	return (
		isRecord(value) &&
		typeof value.sha256 === "string" &&
		typeof value.fetchedAt === "number" &&
		Number.isFinite(value.fetchedAt) &&
		SiteConfigSchema.safeParse(value.config).success
	);
}

export async function refreshSiteRegistryIfStale(
	apiBaseUrl: string,
	fetchImpl: typeof fetch = fetch,
): Promise<SiteRegistry> {
	const now = Date.now();
	let cached: CachedSiteRegistry | null = null;
	try {
		const stored = await browser.storage.local.get(SITE_REGISTRY_CACHE_KEY);
		const raw = stored[SITE_REGISTRY_CACHE_KEY];
		if (isCachedSiteRegistry(raw)) {
			cached = raw;
			memoryRegistry = raw.registry;
			if (now - raw.fetchedAt < SITE_REGISTRY_TTL_MS) {
				return raw.registry;
			}
		}
	} catch {
		// Fall back to bundled/in-memory registry.
	}

	const endpoint = `${apiBaseUrl.replace(/\/$/, "")}/api/v1/config/registry`;
	try {
		const headers: Record<string, string> = {};
		if (cached?.etag) {
			headers["If-None-Match"] = cached.etag;
		}
		const response = await fetchImpl(endpoint, { headers });
		if (response.status === 304 && cached) {
			const updated: CachedSiteRegistry = { ...cached, fetchedAt: now };
			await browser.storage.local.set({ [SITE_REGISTRY_CACHE_KEY]: updated }).catch(() => undefined);
			return cached.registry;
		}
		if (!response.ok) {
			return memoryRegistry;
		}
		const parsed = SiteRegistrySchema.safeParse(await response.json());
		if (!parsed.success) {
			return memoryRegistry;
		}
		const etag = response.headers.get("etag") ?? undefined;
		const nextCached: CachedSiteRegistry = {
			registry: parsed.data,
			fetchedAt: now,
			...(etag ? { etag } : {}),
		};
		memoryRegistry = parsed.data;
		await browser.storage.local.set({ [SITE_REGISTRY_CACHE_KEY]: nextCached }).catch(() => undefined);
		return parsed.data;
	} catch {
		return memoryRegistry;
	}
}

export async function loadSiteConfigForKey(
	siteKey: string,
	apiBaseUrl?: string,
	fetchImpl: typeof fetch = fetch,
): Promise<SiteConfig | null> {
	const registryEntry = memoryRegistry.sites[siteKey];
	const bundled = BUNDLED_SITE_CONFIGS[siteKey] ?? null;
	if (!registryEntry) {
		return bundled;
	}

	const mem = memorySiteConfigs.get(siteKey);
	if (mem && mem.sha256 === registryEntry.sha256) {
		return mem.config;
	}

	const storageKey = `${SITE_CONFIG_CACHE_PREFIX}${siteKey}`;
	try {
		const stored = await browser.storage.local.get(storageKey);
		const raw = stored[storageKey];
		if (isCachedSiteConfig(raw) && raw.sha256 === registryEntry.sha256) {
			memorySiteConfigs.set(siteKey, { config: raw.config, sha256: raw.sha256 });
			return raw.config;
		}
	} catch {
		// Continue to remote or bundled fallback.
	}

	if (!apiBaseUrl) {
		return mem?.config ?? bundled;
	}

	const endpoint = `${apiBaseUrl.replace(/\/$/, "")}/api/v1/config/sites/${encodeURIComponent(
		siteKey,
	)}?v=${encodeURIComponent(registryEntry.sha256)}`;
	try {
		const response = await fetchImpl(endpoint);
		if (!response.ok) {
			return mem?.config ?? bundled;
		}
		const parsed = SiteConfigSchema.safeParse(await response.json());
		if (!parsed.success || parsed.data.siteKey !== siteKey) {
			return mem?.config ?? bundled;
		}
		const nextCached: CachedSiteConfig = {
			config: parsed.data,
			sha256: registryEntry.sha256,
			fetchedAt: Date.now(),
		};
		memorySiteConfigs.set(siteKey, { config: parsed.data, sha256: registryEntry.sha256 });
		await browser.storage.local.set({ [storageKey]: nextCached }).catch(() => undefined);
		return parsed.data;
	} catch {
		return mem?.config ?? bundled;
	}
}
