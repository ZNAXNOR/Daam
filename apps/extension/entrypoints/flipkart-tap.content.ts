import { installMainWorldTap } from "../src/bridge/mainWorldTap";

const FLIPKART_BRIDGE_CHANNEL = "daam-flipkart-bridge-v1";

export default defineContentScript({
	matches: ["*://www.flipkart.com/*"],
	world: "MAIN",
	runAt: "document_start",
	main() {
		installMainWorldTap({
			channelToken: FLIPKART_BRIDGE_CHANNEL,
			hydrationGlobals: ["__INITIAL_STATE__"],
			urlAllowPatterns: ["/api/\\d+/page/fetch\\b", "/api/\\d+/product/"],
		});
	},
});
