import { SelectorsConfigSchema } from "@daam/contracts";
import bundledSelectors from "./selectors.json";

const SELECTORS_CACHE_KEY = "daam_selectors_cache";
const SELECTORS_TTL_MS = 24 * 60 * 60 * 1000;

type SelectorGroups = typeof bundledSelectors;
type ActiveSelectors = Omit<SelectorGroups, "version"> & {
	version: string;
};

interface CachedSelectors {
	selectors: ActiveSelectors;
	fetchedAt: number;
}

if (!SelectorsConfigSchema.safeParse(bundledSelectors).success) {
	throw new Error("Bundled selector configuration is invalid.");
}
const BUNDLED_SELECTORS: ActiveSelectors = bundledSelectors;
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

function isActiveSelectors(value: unknown): value is ActiveSelectors {
	if (!SelectorsConfigSchema.safeParse(value).success || !isRecord(value)) {
		return false;
	}
	return Object.entries(bundledSelectors)
		.filter(([platform]) => platform !== "version" && platform !== "schemaVersion")
		.every(([platform, localGroup]) => matchesSelectorShape(localGroup, value[platform]));
}

function isCachedSelectors(value: unknown): value is CachedSelectors {
	return (
		isRecord(value) &&
		typeof value.fetchedAt === "number" &&
		Number.isFinite(value.fetchedAt) &&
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

export async function loadSelectors(): Promise<ActiveSelectors> {
	try {
		const stored = await browser.storage.local.get(SELECTORS_CACHE_KEY);
		const cached = stored[SELECTORS_CACHE_KEY];
		if (
			isCachedSelectors(cached) &&
			Date.now() - cached.fetchedAt >= 0 &&
			Date.now() - cached.fetchedAt < SELECTORS_TTL_MS
		) {
			return setActiveSelectors(cached.selectors);
		}
	} catch {}

	try {
		const selectorsUrl = import.meta.env.WXT_SELECTORS_URL;
		if (!selectorsUrl) {
			throw new Error("WXT_SELECTORS_URL is not configured.");
		}

		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), 5_000);
		let response: Response;
		try {
			response = await fetch(selectorsUrl, { signal: controller.signal });
		} finally {
			clearTimeout(timeout);
		}
		if (!response.ok) {
			throw new Error(`Selector request failed with status ${response.status}.`);
		}

		const remote: unknown = await response.json();
		if (!isActiveSelectors(remote)) {
			throw new Error("Remote selector configuration has an invalid shape.");
		}

		try {
			await browser.storage.local.set({
				[SELECTORS_CACHE_KEY]: { selectors: remote, fetchedAt: Date.now() },
			});
		} catch {}

		return setActiveSelectors(remote);
	} catch {
		return setActiveSelectors(BUNDLED_SELECTORS);
	}
}
