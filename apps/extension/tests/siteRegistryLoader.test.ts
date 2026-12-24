import { BUNDLED_SITE_CONFIGS, BUNDLED_SITE_REGISTRY } from "@daam/site-configs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	loadSiteConfigForKey,
	resolveSubStoreContext,
	SITE_CONFIG_CACHE_PREFIX,
} from "../src/config/siteRegistryLoader";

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

describe("siteRegistryLoader & sub-store resolution", () => {
	beforeEach(() => {
		storageBacking.clear();
		vi.clearAllMocks();
	});

	it("resolves Amazon retail, business, books, amazon_now, and fresh sub-store contexts", () => {
		const amazon = BUNDLED_SITE_CONFIGS.amazon_in!;

		expect(
			resolveSubStoreContext(amazon, new URL("https://www.amazon.in/dp/B09G9BL5CP")),
		).toEqual({
			platform: "amazon_in",
			vertical: "ecommerce",
		});

		expect(
			resolveSubStoreContext(amazon, new URL("https://business.amazon.in/dp/B09G9BL5CP")),
		).toEqual({
			platform: "amazon_in",
			vertical: "ecommerce",
			subStore: "business",
		});

		expect(
			resolveSubStoreContext(
				amazon,
				new URL("https://www.amazon.in/dp/B09G9BL5CP"),
				["Books", "Fiction"],
			),
		).toEqual({
			platform: "amazon_in",
			vertical: "ecommerce",
			subStore: "books",
		});

		expect(
			resolveSubStoreContext(
				amazon,
				new URL("https://www.amazon.in/alm/storefront?almBrandId=ctnow"),
			),
		).toEqual({
			platform: "amazon_now",
			vertical: "quick_commerce",
			subStore: "amazon_now",
		});

		expect(
			resolveSubStoreContext(amazon, new URL("https://www.amazon.in/fresh")),
		).toEqual({
			platform: "amazon_now",
			vertical: "quick_commerce",
			subStore: "fresh",
		});

		expect(
			resolveSubStoreContext(
				amazon,
				new URL("https://www.amazon.in/tez/browse/search?qcbrand=qqfsWw9RkO&searchKeyword=milk"),
			),
		).toEqual({
			platform: "amazon_now",
			vertical: "quick_commerce",
			subStore: "amazon_now",
		});
	});

	it("resolves Flipkart retail, minutes, and books sub-store contexts", () => {
		const flipkart = BUNDLED_SITE_CONFIGS.flipkart!;

		expect(
			resolveSubStoreContext(
				flipkart,
				new URL("https://www.flipkart.com/nothing-phone/p/itm123?pid=MOB123"),
			),
		).toEqual({
			platform: "flipkart",
			vertical: "ecommerce",
		});

		expect(
			resolveSubStoreContext(
				flipkart,
				new URL("https://www.flipkart.com/search?q=milk&marketplace=HYPERLOCAL"),
			),
		).toEqual({
			platform: "flipkart_minutes",
			vertical: "quick_commerce",
			subStore: "minutes",
		});

		expect(
			resolveSubStoreContext(
				flipkart,
				new URL("https://www.flipkart.com/books/pr?sid=bks"),
			),
		).toEqual({
			platform: "flipkart",
			vertical: "ecommerce",
			subStore: "books",
		});
	});

	it("returns bundled config when sha matches and falls back on corrupt remote JSON", async () => {
		const expectedSha = BUNDLED_SITE_REGISTRY.sites.flipkart!.sha256;
		const fetchSpy = vi.fn(async () => {
			return new Response(JSON.stringify({ invalid: true }), { status: 200 });
		});

		const config = await loadSiteConfigForKey(
			"flipkart",
			"https://api.example.com",
			fetchSpy as unknown as typeof fetch,
		);
		expect(config?.siteKey).toBe("flipkart");
		// Bundled sha already matches registry sha, so no redundant fetch needed
		expect(fetchSpy).not.toHaveBeenCalled();

		// When registry sha changes or storage is stale, corrupt remote JSON falls back safely
		const originalSha = BUNDLED_SITE_REGISTRY.sites.flipkart!.sha256;
		BUNDLED_SITE_REGISTRY.sites.flipkart!.sha256 = "0".repeat(64);
		storageBacking.set(`${SITE_CONFIG_CACHE_PREFIX}flipkart`, {
			config: BUNDLED_SITE_CONFIGS.flipkart,
			sha256: "f".repeat(64),
			fetchedAt: Date.now(),
		});

		const fallbackConfig = await loadSiteConfigForKey(
			"flipkart",
			"https://api.example.com",
			fetchSpy as unknown as typeof fetch,
		);
		expect(fallbackConfig?.siteKey).toBe("flipkart");
		expect(fallbackConfig?.defaultPlatform).toBe("flipkart");

		BUNDLED_SITE_REGISTRY.sites.flipkart!.sha256 = originalSha;
		void expectedSha;
	});
});
