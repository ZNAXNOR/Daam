import { chromium, type Page } from "playwright";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

interface AmazonSelectors {
	amazon_in: {
		title: string[];
		dealPrice: string[];
		imageUrl: string[];
		search: {
			card: string[];
			title: string[];
			price: string[];
			image: string[];
		};
		carousel: {
			card: string[];
			title: string[];
			price: string[];
		};
	};
}

interface AuditResult {
	url: string;
	totalUniqueAsins: number;
	cardsMatched: number;
	withTitle: number;
	withPrice: number;
	withImage: number;
	coveragePercent: number;
	flagged: boolean;
}

const SELECTORS_PATH = resolve(process.cwd(), "apps/extension/src/config/selectors.json");
const METRICS_SOURCE_PATH = resolve(process.cwd(), "scripts/audit-selector-metrics.js");
const DEFAULT_URLS = [
	"https://www.amazon.in/",
	"https://www.amazon.in/s?k=wireless+earbuds",
	"https://www.amazon.in/deals",
	"https://www.amazon.in/gp/bestsellers",
	"https://www.amazon.in/dp/B08FXNP7CH",
];

function parseUrls(): string[] {
	const configuredUrls = process.env.AMAZON_AUDIT_URLS?.split(/[,\r\n]+/)
		.map((url) => url.trim())
		.filter(Boolean);
	return configuredUrls?.length ? configuredUrls : DEFAULT_URLS;
}

async function auditPage(
	page: Page,
	url: string,
	selectors: AmazonSelectors,
): Promise<AuditResult> {
	await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
	await page.evaluate("window.scrollBy(0, Math.max(600, window.innerHeight))");
	await page.waitForTimeout(2_000);

	const metricsSource = await readFile(METRICS_SOURCE_PATH, "utf8");
	const metrics = await page.evaluate(`(${metricsSource})(${JSON.stringify(selectors)})`);

	const coveragePercent = metrics.totalUniqueAsins
		? Math.min(100, Math.round((metrics.cardsMatched / metrics.totalUniqueAsins) * 100))
		: 0;
	return {
		url,
		...metrics,
		coveragePercent,
		flagged: metrics.cardsMatched === 0 || coveragePercent < 70,
	};
}

async function main(): Promise<void> {
	const selectorsFile = await readFile(SELECTORS_PATH, "utf8");
	const selectors = JSON.parse(selectorsFile) as AmazonSelectors;
	const browser = await chromium.launch({ headless: false });
	try {
		const page = await browser.newPage();
		const results: AuditResult[] = [];
		for (const url of parseUrls()) {
			try {
				results.push(await auditPage(page, url, selectors));
			} catch (error) {
				console.error(`Selector audit failed for ${url}:`, error);
			}
		}
		console.table(
			results.map(
				({ url, totalUniqueAsins, cardsMatched, withTitle, withPrice, withImage }) => ({
					url,
					totalUniqueAsins,
					cardsMatched,
					withTitle,
					withPrice,
					withImage,
				}),
			),
		);
		for (const result of results.filter((entry) => entry.flagged)) {
			console.warn(
				`Low selector coverage (${result.coveragePercent}%): ${result.url} ` +
					`(${result.cardsMatched}/${result.totalUniqueAsins} ASINs)`,
			);
		}
	} finally {
		await browser.close();
	}
}

main().catch((error: unknown) => {
	console.error("Selector audit failed:", error);
	process.exitCode = 1;
});
