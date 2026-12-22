import { SelectorsConfigSchema } from "@daam/contracts";
import bundledSelectors from "./selectors.json";

export const SELECTORS_CACHE_KEY = "daam_selectors_cache";
export const SELECTORS_TTL_MS = 24 * 60 * 60 * 1000;

type SelectorGroups = typeof bundledSelectors;
export type ActiveSelectors = Omit<SelectorGroups, "version"> & {
	version: string;
};

export interface CachedSelectors {
	selectors: ActiveSelectors;
	fetchedAt: number;
	etag?: string;
}

if (!SelectorsConfigSchema.safeParse(bundledSelectors).success) {
	throw new Error("Bundled selector configuration is invalid.");
}
export const BUNDLED_SELECTORS: ActiveSelectors = bundledSelectors;
let activeSelectorVersion = BUNDLED_SELECTORS.version;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function matchesSelectorShape(template: unknown, candidate: unknown): boolean {
	if (Array.isArray(template)) {
		return (
			Array.isArray(candidate) &&
			candidate.length <= 100 &&
			candidate.every((selector) => typeof selector === "string")
		);
	}
	if (typeof template === "string") {
		return typeof candidate === "string";
	}
	if (!isRecord(template) || !isRecord(candidate)) {
		return false;
	}

	return Object.entries(template).every(([key, value]) =>
		matchesSelectorShape(value, candidate[key]),
	);
}

export function isActiveSelectors(value: unknown): value is ActiveSelectors {
	if (!SelectorsConfigSchema.safeParse(value).success || !isRecord(value)) {
		return false;
	}
	return Object.entries(bundledSelectors)
		.filter(([platform]) => platform !== "version" && platform !== "schemaVersion")
		.every(([platform, localGroup]) => matchesSelectorShape(localGroup, value[platform]));
}

export function isCachedSelectors(value: unknown): value is CachedSelectors {
	return (
		isRecord(value) &&
		typeof value.fetchedAt === "number" &&
		Number.isFinite(value.fetchedAt) &&
		(value.etag === undefined || typeof value.etag === "string") &&
		isActiveSelectors(value.selectors)
	);
}

function setActiveSelectors(value: ActiveSelectors): ActiveSelectors {
	activeSelectorVersion = value.version;
	return value;
}

export function getActiveSelectorVersion(): string {
	return activeSelectorVersion;
}

/**
 * Reads selectors from `chrome.storage.local` with immediate fallback to bundled JSON.
 * Remote refreshes are handled asynchronously in the background service worker.
 */
export async function loadSelectors(): Promise<ActiveSelectors> {
	try {
		const stored = await browser.storage.local.get(SELECTORS_CACHE_KEY);
		const cached = stored[SELECTORS_CACHE_KEY];
		if (isCachedSelectors(cached)) {
			return setActiveSelectors(cached.selectors);
		}
	} catch {}

	return setActiveSelectors(BUNDLED_SELECTORS);
}
