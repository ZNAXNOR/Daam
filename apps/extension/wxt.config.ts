import { defineConfig } from "wxt";
import tailwindcss from "@tailwindcss/vite";
import { randomBytes } from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import { snapshotMiddleware } from "./src/dev/snapshotMiddleware";

const AMAZON_DOMAINS = [
	"https://*.amazon.in/*",
	"https://*.amazon.com/*",
	"https://*.amazon.co.uk/*",
	"https://*.amazon.de/*",
	"https://*.amazon.ca/*",
	"https://*.amazon.co.jp/*",
	"https://*.amazon.com.au/*",
];

const envDir = path.resolve(__dirname, "../..");

function readEnvValue(envPath: string, key: string): string | undefined {
	if (!fs.existsSync(envPath)) {
		return undefined;
	}
	const env = fs.readFileSync(envPath, "utf8");
	const match = env.match(new RegExp(`^${key}=(.*)$`, "m"));
	return match?.[1]?.trim().replace(/^['"]|['"]$/g, "");
}

const apiUrl = (
	readEnvValue(path.join(envDir, ".env"), "WXT_API_URL") ??
	readEnvValue(path.join(__dirname, ".env"), "WXT_API_URL") ??
	"http://localhost:3002"
).replace(/\/$/, "");
const apiOrigin = new URL(apiUrl).origin;
const webUrl = (
	readEnvValue(path.join(envDir, ".env"), "WXT_WEB_URL") ??
	readEnvValue(path.join(__dirname, ".env"), "WXT_WEB_URL") ??
	apiUrl
).replace(/\/$/, "");
const webOrigin = new URL(webUrl).origin;
const isLocalWebOrigin =
	webOrigin.startsWith("http://localhost") || webOrigin.startsWith("http://127.0.0.1");
const selectorsUrl =
	readEnvValue(path.join(envDir, ".env"), "WXT_SELECTORS_URL") ??
	readEnvValue(path.join(__dirname, ".env"), "WXT_SELECTORS_URL") ??
	`${apiUrl}/api/v1/config/selectors`;
const exclusionsUrl =
	readEnvValue(path.join(envDir, ".env"), "WXT_EXCLUSIONS_URL") ??
	readEnvValue(path.join(__dirname, ".env"), "WXT_EXCLUSIONS_URL") ??
	`${apiUrl}/api/v1/config/exclusions`;
const DEV_SNAPSHOT_PORT = 3000;
let devSessionToken: string | undefined;

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
	dev: {
		server: {
			host: "127.0.0.1",
			port: DEV_SNAPSHOT_PORT,
			strictPort: true,
			origin: "http://127.0.0.1",
		},
	},
	manifest: (env) => ({
		name: "Daam — Price Intelligence",
		description: "Crowdsourced price verification and fake-discount detector.",
		permissions: ["storage", "alarms", "tabs", "scripting"],
		host_permissions: [
			`${apiOrigin}/*`,
			...(webOrigin !== apiOrigin ? [`${webOrigin}/*`] : []),
			...AMAZON_DOMAINS,
			"*://business.amazon.in/*",
			"*://www.flipkart.com/*",
			"*://*.flipkart.com/*",
			"*://*.zeptonow.com/*",
			"*://*.zepto.com/*",
			"*://www.swiggy.com/*",
			"*://*.blinkit.com/*",
			"*://*.bigbasket.com/*",
			"*://*.1mg.com/*",
			"*://*.pharmeasy.in/*",
			"*://*.truemeds.in/*",
			"*://*.netmeds.com/*",
			"*://*.orangehealth.in/*",
			"https://raw.githubusercontent.com/*",
			...(env.command === "serve" || isLocalWebOrigin
				? ["http://127.0.0.1/*", "http://localhost/*"]
				: []),
		],
	}),
	vite: (env) => {
		const isDevServer = env.command === "serve";
		const devSnapshotToken = isDevServer
			? (devSessionToken ??= randomBytes(32).toString("hex"))
			: undefined;
		const devSnapshotUrl = isDevServer
			? `http://127.0.0.1:${DEV_SNAPSHOT_PORT}`
			: undefined;
		return {
			envDir,
			envPrefix: ["WXT_"],
			define: {
				"import.meta.env.WXT_API_URL": JSON.stringify(apiUrl),
				"import.meta.env.WXT_WEB_URL": JSON.stringify(webUrl),
				"import.meta.env.WXT_SELECTORS_URL": JSON.stringify(selectorsUrl),
				"import.meta.env.WXT_EXCLUSIONS_URL": JSON.stringify(exclusionsUrl),
				...(isDevServer
					? {
							"import.meta.env.DAAM_DEV_SNAPSHOT_URL": JSON.stringify(devSnapshotUrl),
							"import.meta.env.DAAM_DEV_SNAPSHOT_TOKEN": JSON.stringify(devSnapshotToken),
						}
					: {}),
			},
			plugins: [
				tailwindcss(),
				...(isDevServer
					? [
							snapshotMiddleware({
								snapshotRoot: path.resolve(envDir, ".debug-snapshots"),
								token: devSnapshotToken ?? "",
							}),
						]
					: []),
			],
		};
	},
});
