import bundledExclusions from "./exclusions.json";

const EXCLUSIONS_CACHE_KEY = "daam_exclusions_cache";
const EXCLUSIONS_TTL_MS = 24 * 60 * 60 * 1000;

export type ExclusionsConfig = typeof bundledExclusions;

interface CachedExclusions {
	config: ExclusionsConfig;
	fetchedAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isExclusionsConfig(value: unknown): value is ExclusionsConfig {
	if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.globalProtocols)) {
		return false;
	}
	if (!value.globalProtocols.every((protocol) => typeof protocol === "string")) {
		return false;
	}
	if (!isRecord(value.domains)) {
		return false;
	}

	return Object.values(value.domains).every(
		(domain) =>
			isRecord(domain) &&
			Array.isArray(domain.exactPaths) &&
			domain.exactPaths.every((path) => typeof path === "string") &&
			Array.isArray(domain.pathPrefixes) &&
			domain.pathPrefixes.every((path) => typeof path === "string"),
	);
}

function isCachedExclusions(value: unknown): value is CachedExclusions {
	return (
		isRecord(value) &&
		typeof value.fetchedAt === "number" &&
		Number.isFinite(value.fetchedAt) &&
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

export async function loadExclusions(): Promise<ExclusionsConfig> {
	try {
		const stored = await browser.storage.local.get(EXCLUSIONS_CACHE_KEY);
		const cached = stored[EXCLUSIONS_CACHE_KEY];
		if (
			isCachedExclusions(cached) &&
			Date.now() - cached.fetchedAt >= 0 &&
			Date.now() - cached.fetchedAt < EXCLUSIONS_TTL_MS
		) {
			return cached.config;
		}
	} catch {}

	try {
		const exclusionsUrl = import.meta.env.WXT_EXCLUSIONS_URL;
		if (!exclusionsUrl) {
			throw new Error("WXT_EXCLUSIONS_URL is not configured.");
		}

		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), 5_000);
		let response: Response;
		try {
			response = await fetch(exclusionsUrl, { signal: controller.signal });
		} finally {
			clearTimeout(timeout);
		}
		if (!response.ok) {
			throw new Error(`Exclusions request failed with status ${response.status}.`);
		}

		const config: unknown = await response.json();
		if (!isExclusionsConfig(config)) {
			throw new Error("Remote exclusions configuration has an invalid shape.");
		}
		try {
			await browser.storage.local.set({
				[EXCLUSIONS_CACHE_KEY]: { config, fetchedAt: Date.now() },
			});
		} catch {}
		return config;
	} catch {
		return bundledExclusions;
	}
}
