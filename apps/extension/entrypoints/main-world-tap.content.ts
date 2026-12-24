import { BUNDLED_SITE_CONFIGS, BUNDLED_SITE_REGISTRY } from "@daam/site-configs";
import { installMainWorldTap } from "../src/bridge/mainWorldTap";
import { findSiteKeyForHostname } from "../src/config/siteRegistryLoader";

export default defineContentScript({
	matches: [
		"*://www.flipkart.com/*",
		"*://flipkart.com/*",
		"*://www.zeptonow.com/*",
		"*://zeptonow.com/*",
		"*://www.zepto.com/*",
		"*://zepto.com/*",
		"*://www.swiggy.com/instamart*",
		"*://blinkit.com/*",
		"*://www.blinkit.com/*",
		"*://www.bigbasket.com/*",
		"*://bigbasket.com/*",
	],
	world: "MAIN",
	runAt: "document_start",
	main() {
		const siteKey = findSiteKeyForHostname(
			window.location.hostname,
			BUNDLED_SITE_REGISTRY,
		);
		if (!siteKey) {
			return;
		}
		if (
			siteKey === "instamart" &&
			!window.location.pathname.startsWith("/instamart")
		) {
			return;
		}
		const tapConfig = BUNDLED_SITE_CONFIGS[siteKey]?.mainWorldTap;
		if (!tapConfig) {
			return;
		}
		installMainWorldTap({
			channelToken: `daam-${siteKey}-bridge-v1`,
			hydrationGlobals: tapConfig.hydrationGlobals,
			urlAllowPatterns: tapConfig.urlAllowPatterns,
		});
	},
});
