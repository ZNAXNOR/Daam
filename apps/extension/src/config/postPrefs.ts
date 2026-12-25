import { StorePlatformSchema, type StorePlatform } from "@daam/contracts";

export const DISABLED_POST_PLATFORMS_KEY = "daam_disabled_post_platforms";
export const DISABLED_CHIP_PLATFORMS_KEY = "daam_disabled_chip_platforms";

export function normalizeDisabledPlatforms(raw: unknown): StorePlatform[] {
	if (!Array.isArray(raw)) {
		return [];
	}

	const seen = new Set<StorePlatform>();
	for (const item of raw) {
		const parsed = StorePlatformSchema.safeParse(item);
		if (parsed.success) {
			seen.add(parsed.data);
		}
	}
	return Array.from(seen);
}

async function getPlatformsByKey(key: string): Promise<StorePlatform[]> {
	try {
		const stored = await browser.storage.local.get(key);
		return normalizeDisabledPlatforms(stored[key]);
	} catch {
		return [];
	}
}

async function setPlatformsByKey(
	key: string,
	platforms: unknown,
): Promise<StorePlatform[]> {
	const normalized = normalizeDisabledPlatforms(platforms);
	await browser.storage.local.set({ [key]: normalized });
	return normalized;
}

export function getDisabledPostPlatforms(): Promise<StorePlatform[]> {
	return getPlatformsByKey(DISABLED_POST_PLATFORMS_KEY);
}

export function setDisabledPostPlatforms(
	platforms: unknown,
): Promise<StorePlatform[]> {
	return setPlatformsByKey(DISABLED_POST_PLATFORMS_KEY, platforms);
}

export function getDisabledChipPlatforms(): Promise<StorePlatform[]> {
	return getPlatformsByKey(DISABLED_CHIP_PLATFORMS_KEY);
}

export function setDisabledChipPlatforms(
	platforms: unknown,
): Promise<StorePlatform[]> {
	return setPlatformsByKey(DISABLED_CHIP_PLATFORMS_KEY, platforms);
}

export async function isPlatformPostDisabled(
	platform: StorePlatform | string,
): Promise<boolean> {
	const parsed = StorePlatformSchema.safeParse(platform);
	if (!parsed.success) {
		return false;
	}
	const disabled = await getDisabledPostPlatforms();
	return disabled.includes(parsed.data);
}

export async function isPlatformChipDisabled(
	platform: StorePlatform | string,
): Promise<boolean> {
	const parsed = StorePlatformSchema.safeParse(platform);
	if (!parsed.success) {
		return false;
	}
	const disabled = await getDisabledChipPlatforms();
	return disabled.includes(parsed.data);
}
