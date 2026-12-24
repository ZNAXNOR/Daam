import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SiteConfigSchema, SiteRegistrySchema } from "@daam/contracts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const sitesDir = path.join(rootDir, "sites");
const registryPath = path.join(rootDir, "registry.json");

const ENABLED_SITES = new Set([
	"amazon_in",
	"flipkart",
	"zepto",
	"instamart",
	"blinkit",
	"bigbasket",
	"tata_1mg",
	"pharmeasy",
	"truemeds",
	"netmeds",
	"orange_health",
]);

const siteFiles = fs
	.readdirSync(sitesDir)
	.filter((name) => name.endsWith(".json"))
	.sort();

const sites = {};

for (const fileName of siteFiles) {
	const filePath = path.join(sitesDir, fileName);
	const raw = fs.readFileSync(filePath, "utf8");
	const parsedJson = JSON.parse(raw);
	const siteConfig = SiteConfigSchema.parse(parsedJson);
	const expectedKey = fileName.replace(/\.json$/, "");
	if (siteConfig.siteKey !== expectedKey) {
		throw new Error(
			`Site config ${fileName} has mismatched siteKey "${siteConfig.siteKey}"`,
		);
	}
	const sha256 = createHash("sha256").update(raw, "utf8").digest("hex");
	const platforms = Array.from(
		new Set([
			siteConfig.defaultPlatform,
			...siteConfig.subStoreRules
				.map((rule) => rule.platformOverride)
				.filter((platform) => Boolean(platform)),
		]),
	);
	sites[siteConfig.siteKey] = {
		enabled: ENABLED_SITES.has(siteConfig.siteKey),
		domains: siteConfig.domains,
		configPath: `sites/${fileName}`,
		sha256,
		platforms,
	};
}

const registry = SiteRegistrySchema.parse({
	schemaVersion: 1,
	generatedAt: new Date().toISOString(),
	sites,
});

fs.writeFileSync(registryPath, `${JSON.stringify(registry, null, 2)}\n`, "utf8");
console.log(
	`Generated registry.json with ${Object.keys(registry.sites).length} site configs.`,
);
