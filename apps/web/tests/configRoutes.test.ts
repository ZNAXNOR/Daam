import { SiteConfigSchema, SiteRegistrySchema } from "@daam/contracts";
import { describe, expect, it } from "vitest";
import { GET as getRegistry } from "@/app/api/v1/config/registry/route";
import { GET as getSiteConfig } from "@/app/api/v1/config/sites/[siteKey]/route";

describe("edge-cacheable site config routes", () => {
	it("serves registry JSON with ETag and returns 304 on matching If-None-Match", async () => {
		const res = await getRegistry(
			new Request("https://daam.example/api/v1/config/registry"),
		);
		expect(res.status).toBe(200);
		const etag = res.headers.get("etag");
		expect(etag).toBeTruthy();
		expect(res.headers.get("cache-control")).toContain("max-age=300");

		const body = await res.json();
		expect(SiteRegistrySchema.safeParse(body).success).toBe(true);

		const notModified = await getRegistry(
			new Request("https://daam.example/api/v1/config/registry", {
				headers: { "if-none-match": etag! },
			}),
		);
		expect(notModified.status).toBe(304);
	});

	it("serves per-site JSON with immutable caching when ?v=sha matches, 304 on ETag, and 404 on invalid key", async () => {
		const registryRes = await getRegistry(
			new Request("https://daam.example/api/v1/config/registry"),
		);
		const registry = SiteRegistrySchema.parse(await registryRes.json());
		const amazonSha = registry.sites.amazon_in!.sha256;

		const siteRes = await getSiteConfig(
			new Request(
				`https://daam.example/api/v1/config/sites/amazon_in?v=${amazonSha}`,
			),
			{ params: Promise.resolve({ siteKey: "amazon_in" }) },
		);
		expect(siteRes.status).toBe(200);
		expect(siteRes.headers.get("etag")).toBe(`"${amazonSha}"`);
		expect(siteRes.headers.get("cache-control")).toContain("immutable");
		const siteBody = await siteRes.json();
		expect(SiteConfigSchema.safeParse(siteBody).success).toBe(true);

		const notModified = await getSiteConfig(
			new Request("https://daam.example/api/v1/config/sites/amazon_in", {
				headers: { "if-none-match": `"${amazonSha}"` },
			}),
			{ params: Promise.resolve({ siteKey: "amazon_in" }) },
		);
		expect(notModified.status).toBe(304);

		const notFound = await getSiteConfig(
			new Request("https://daam.example/api/v1/config/sites/unknown_site"),
			{ params: Promise.resolve({ siteKey: "unknown_site" }) },
		);
		expect(notFound.status).toBe(404);

		const badKey = await getSiteConfig(
			new Request("https://daam.example/api/v1/config/sites/Bad-Key!"),
			{ params: Promise.resolve({ siteKey: "Bad-Key!" }) },
		);
		expect(badKey.status).toBe(404);
	});
});
