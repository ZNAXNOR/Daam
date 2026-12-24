import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	getVerticalForPlatform,
	PLATFORM_VERTICAL_MAP,
	SiteConfigSchema,
	SiteRegistrySchema,
} from "../src/index";

describe("16-site taxonomy & siteConfig contracts", () => {
	it("maps all 16 Indian marketplace sites across 4 verticals including amazon_now and truemeds_labs", () => {
		expect(getVerticalForPlatform("amazon_in")).toBe("ecommerce");
		expect(getVerticalForPlatform("flipkart")).toBe("ecommerce");
		expect(getVerticalForPlatform("amazon_now")).toBe("quick_commerce");
		expect(getVerticalForPlatform("flipkart_minutes")).toBe("quick_commerce");
		expect(getVerticalForPlatform("zepto")).toBe("quick_commerce");
		expect(getVerticalForPlatform("instamart")).toBe("quick_commerce");
		expect(getVerticalForPlatform("blinkit")).toBe("quick_commerce");
		expect(getVerticalForPlatform("bigbasket")).toBe("quick_commerce");
		expect(getVerticalForPlatform("bbnow")).toBe("quick_commerce");
		expect(getVerticalForPlatform("tata_1mg")).toBe("pharma");
		expect(getVerticalForPlatform("pharmeasy")).toBe("pharma");
		expect(getVerticalForPlatform("truemeds")).toBe("pharma");
		expect(getVerticalForPlatform("netmeds")).toBe("pharma");
		expect(getVerticalForPlatform("tata_1mg_labs")).toBe("lab_test");
		expect(getVerticalForPlatform("pharmeasy_labs")).toBe("lab_test");
		expect(getVerticalForPlatform("truemeds_labs")).toBe("lab_test");
		expect(getVerticalForPlatform("orange_health")).toBe("lab_test");
		expect(Object.keys(PLATFORM_VERTICAL_MAP).length).toBeGreaterThanOrEqual(16);
	});

	it("validates packages/site-configs/registry.json and every sites/*.json sha256", () => {
		const siteConfigsRoot = path.resolve(import.meta.dirname, "../../site-configs");
		const registryRaw = fs.readFileSync(path.join(siteConfigsRoot, "registry.json"), "utf8");
		const registry = SiteRegistrySchema.parse(JSON.parse(registryRaw));

		expect(registry.sites.amazon_in?.enabled).toBe(true);
		expect(registry.sites.flipkart?.enabled).toBe(true);

		for (const [siteKey, entry] of Object.entries(registry.sites)) {
			const siteRaw = fs.readFileSync(path.join(siteConfigsRoot, entry.configPath), "utf8");
			const actualSha = createHash("sha256").update(siteRaw, "utf8").digest("hex");
			expect(actualSha).toBe(entry.sha256);

			const parsedSite = SiteConfigSchema.parse(JSON.parse(siteRaw));
			expect(parsedSite.siteKey).toBe(siteKey);
			expect(parsedSite.domains).toEqual(entry.domains);
		}
	});
});
