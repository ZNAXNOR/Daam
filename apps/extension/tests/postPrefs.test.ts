import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	DISABLED_CHIP_PLATFORMS_KEY,
	DISABLED_POST_PLATFORMS_KEY,
	getDisabledChipPlatforms,
	getDisabledPostPlatforms,
	isPlatformChipDisabled,
	isPlatformPostDisabled,
	normalizeDisabledPlatforms,
	setDisabledChipPlatforms,
	setDisabledPostPlatforms,
} from "../src/config/postPrefs";

const storageBacking = new Map<string, unknown>();

vi.stubGlobal("browser", {
	storage: {
		local: {
			get: vi.fn(async (keys: string | string[]) => {
				const list = Array.isArray(keys) ? keys : [keys];
				const out: Record<string, unknown> = {};
				for (const key of list) {
					if (storageBacking.has(key)) {
						out[key] = storageBacking.get(key);
					}
				}
				return out;
			}),
			set: vi.fn(async (entries: Record<string, unknown>) => {
				for (const [key, value] of Object.entries(entries)) {
					storageBacking.set(key, value);
				}
			}),
		},
	},
});

describe("postPrefs", () => {
	beforeEach(() => {
		storageBacking.clear();
		vi.clearAllMocks();
	});

	it("normalizes and deduplicates StorePlatform slugs while dropping invalid entries", () => {
		expect(normalizeDisabledPlatforms(null)).toEqual([]);
		expect(normalizeDisabledPlatforms("amazon_in")).toEqual([]);
		expect(
			normalizeDisabledPlatforms([
				"amazon_in",
				"invalid_store",
				"flipkart",
				"amazon_in",
				123,
				"blinkit",
			]),
		).toEqual(["amazon_in", "flipkart", "blinkit"]);
	});

	it("defaults to empty array when nothing is stored", async () => {
		await expect(getDisabledPostPlatforms()).resolves.toEqual([]);
		await expect(isPlatformPostDisabled("amazon_in")).resolves.toBe(false);
	});

	it("persists and reads disabled platforms cleanly", async () => {
		const saved = await setDisabledPostPlatforms([
			"amazon_in",
			"zepto",
			"unknown_platform",
			"amazon_in",
		]);
		expect(saved).toEqual(["amazon_in", "zepto"]);
		expect(storageBacking.get(DISABLED_POST_PLATFORMS_KEY)).toEqual([
			"amazon_in",
			"zepto",
		]);

		await expect(getDisabledPostPlatforms()).resolves.toEqual(["amazon_in", "zepto"]);
		await expect(isPlatformPostDisabled("amazon_in")).resolves.toBe(true);
		await expect(isPlatformPostDisabled("zepto")).resolves.toBe(true);
		await expect(isPlatformPostDisabled("flipkart")).resolves.toBe(false);
		await expect(isPlatformPostDisabled("not_a_store")).resolves.toBe(false);
	});

	it("persists and reads disabled chip platforms cleanly", async () => {
		await expect(getDisabledChipPlatforms()).resolves.toEqual([]);
		await expect(isPlatformChipDisabled("amazon_in")).resolves.toBe(false);

		const saved = await setDisabledChipPlatforms([
			"flipkart",
			"invalid_store",
			"blinkit",
			"flipkart",
		]);
		expect(saved).toEqual(["flipkart", "blinkit"]);
		expect(storageBacking.get(DISABLED_CHIP_PLATFORMS_KEY)).toEqual([
			"flipkart",
			"blinkit",
		]);

		await expect(isPlatformChipDisabled("flipkart")).resolves.toBe(true);
		await expect(isPlatformChipDisabled("blinkit")).resolves.toBe(true);
		await expect(isPlatformChipDisabled("amazon_in")).resolves.toBe(false);
	});
});
