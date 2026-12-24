import {
	FlipkartAdapter,
	FlipkartMinutesAdapter,
} from "../src/adapters/flipkart";
import { isFlipkartMinutesUrl } from "../src/extractors/flipkartData";
import { startMarketplaceRuntime } from "../src/harvesting/marketplaceRuntime";

const FLIPKART_BRIDGE_CHANNEL = "daam-flipkart-bridge-v1";

export default defineContentScript({
	matches: ["*://www.flipkart.com/*"],
	runAt: "document_idle",
	main() {
		const flipkartAdapter = new FlipkartAdapter();
		const minutesAdapter = new FlipkartMinutesAdapter();
		void startMarketplaceRuntime(
			(url) => (isFlipkartMinutesUrl(url) ? minutesAdapter : flipkartAdapter),
			{
				bridgeChannelToken: FLIPKART_BRIDGE_CHANNEL,
			},
		);
	},
});
