import { installMainWorldTap } from "../src/bridge/mainWorldTap";
import { findTapConfigForLocation } from "../src/bridge/tapConfigs";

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
		"*://*.1mg.com/*",
		"*://*.pharmeasy.in/*",
		"*://*.truemeds.in/*",
		"*://*.netmeds.com/*",
		"*://*.orangehealth.in/*",
	],
	world: "MAIN",
	runAt: "document_start",
	main() {
		const tapConfig = findTapConfigForLocation(
			window.location.hostname,
			window.location.pathname,
		);
		if (!tapConfig) {
			return;
		}
		installMainWorldTap({
			channelToken: tapConfig.channelToken,
			hydrationGlobals: [...tapConfig.hydrationGlobals],
			urlAllowPatterns: [...tapConfig.urlAllowPatterns],
		});
	},
});
