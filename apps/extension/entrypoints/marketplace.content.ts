import { BUNDLED_SITE_REGISTRY } from "@daam/site-configs";
import { AmazonInAdapter } from "../src/adapters/amazonIn";
import {
	BbNowAdapter,
	BigBasketAdapter,
	isBbNowUrl,
	isBigBasketHost,
} from "../src/adapters/bigbasket";
import { BlinkitAdapter } from "../src/adapters/blinkit";
import {
	FlipkartAdapter,
	FlipkartMinutesAdapter,
} from "../src/adapters/flipkart";
import { InstamartAdapter } from "../src/adapters/instamart";
import { isNetmedsHost, NetmedsAdapter } from "../src/adapters/netmeds";
import {
	isOrangeHealthHost,
	OrangeHealthAdapter,
} from "../src/adapters/orangeHealth";
import {
	isPharmEasyHost,
	isPharmEasyLabUrl,
	PharmEasyAdapter,
	PharmEasyLabsAdapter,
} from "../src/adapters/pharmeasy";
import {
	isTata1mgHost,
	isTata1mgLabUrl,
	Tata1mgAdapter,
	Tata1mgLabsAdapter,
} from "../src/adapters/tata1mg";
import {
	isTruemedsHost,
	isTruemedsLabUrl,
	TruemedsAdapter,
	TruemedsLabsAdapter,
} from "../src/adapters/truemeds";
import { ZeptoAdapter } from "../src/adapters/zepto";
import { findTapConfigForLocation } from "../src/bridge/tapConfigs";
import { loadSelectors } from "../src/config/selectorLoader";
import {
	isFlipkartHost,
	isFlipkartMinutesUrl,
} from "../src/extractors/flipkartData";
import {
	startMarketplaceRuntime,
	type MarketplaceDevHooks,
} from "../src/harvesting/marketplaceRuntime";
import type { PlatformAdapter } from "../src/harvesting/platformAdapter";

export default defineContentScript({
	matches: [
		"*://*.amazon.in/*",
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
	runAt: "document_idle",
	async main() {
		const amazonAdapter = new AmazonInAdapter();
		const flipkartAdapter = new FlipkartAdapter();
		const flipkartMinutesAdapter = new FlipkartMinutesAdapter();
		const zeptoAdapter = new ZeptoAdapter();
		const instamartAdapter = new InstamartAdapter();
		const blinkitAdapter = new BlinkitAdapter();
		const bigBasketAdapter = new BigBasketAdapter();
		const bbNowAdapter = new BbNowAdapter();
		const tata1mgAdapter = new Tata1mgAdapter();
		const tata1mgLabsAdapter = new Tata1mgLabsAdapter();
		const pharmEasyAdapter = new PharmEasyAdapter();
		const pharmEasyLabsAdapter = new PharmEasyLabsAdapter();
		const truemedsAdapter = new TruemedsAdapter();
		const truemedsLabsAdapter = new TruemedsLabsAdapter();
		const netmedsAdapter = new NetmedsAdapter();
		const orangeHealthAdapter = new OrangeHealthAdapter();

		const resolveAdapterForUrl = (url: URL): PlatformAdapter | null => {
			const host = url.hostname.toLowerCase();
			if (host === "amazon.in" || host.endsWith(".amazon.in")) {
				return amazonAdapter;
			}
			if (isFlipkartHost(host)) {
				return isFlipkartMinutesUrl(url) ? flipkartMinutesAdapter : flipkartAdapter;
			}
			if (
				host === "zeptonow.com" ||
				host.endsWith(".zeptonow.com") ||
				host === "zepto.com" ||
				host.endsWith(".zepto.com")
			) {
				return zeptoAdapter;
			}
			if (
				(host === "swiggy.com" || host.endsWith(".swiggy.com")) &&
				url.pathname.startsWith("/instamart")
			) {
				return instamartAdapter;
			}
			if (host === "blinkit.com" || host.endsWith(".blinkit.com")) {
				return blinkitAdapter;
			}
			if (isBigBasketHost(host)) {
				return isBbNowUrl(url) ? bbNowAdapter : bigBasketAdapter;
			}
			if (isTata1mgHost(host)) {
				return isTata1mgLabUrl(url) ? tata1mgLabsAdapter : tata1mgAdapter;
			}
			if (isPharmEasyHost(host)) {
				return isPharmEasyLabUrl(url) ? pharmEasyLabsAdapter : pharmEasyAdapter;
			}
			if (isTruemedsHost(host)) {
				return isTruemedsLabUrl(url) ? truemedsLabsAdapter : truemedsAdapter;
			}
			if (isNetmedsHost(host)) {
				return netmedsAdapter;
			}
			if (isOrangeHealthHost(host)) {
				return orangeHealthAdapter;
			}
			return null;
		};

		const currentUrl = new URL(window.location.href);
		const tapConfig = findTapConfigForLocation(
			currentUrl.hostname,
			currentUrl.pathname,
		);
		const bridgeChannelToken = tapConfig?.channelToken;
		void BUNDLED_SITE_REGISTRY;

		await startMarketplaceRuntime(resolveAdapterForUrl, {
			bridgeChannelToken,
			enableCarouselsOnListing: (url) =>
				(url.hostname === "amazon.in" || url.hostname.endsWith(".amazon.in")) &&
				/^\/gp\/bestsellers(?:\/|$)/i.test(url.pathname),
			getSelectorConfig: async (platform) =>
				platform === "amazon_in" || platform === "amazon_now"
					? (await loadSelectors()).amazon_in
					: undefined,
			loadDevHooks: async (): Promise<MarketplaceDevHooks> => {
				if (!import.meta.env.DEV) {
					return {};
				}
				const devSnapshotModule = await import("../src/utils/devSnapshot");
				return {
					createSnapshotTracker: (selectorConfig, isExcludedFn) =>
						new devSnapshotModule.DevSnapshotTracker(
							selectorConfig as ConstructorParameters<
								typeof devSnapshotModule.DevSnapshotTracker
							>[0],
							isExcludedFn,
						),
					registerHotkey: (tracker) =>
						devSnapshotModule.registerManualCaptureHotkey(
							tracker as Parameters<
								typeof devSnapshotModule.registerManualCaptureHotkey
							>[0],
						),
					onDebugOverlayUpdate: (extractedCards, failedCards, capturedIds) => {
						void import("../src/dev/amazonSelectorDebug").then(
							({ updateAmazonSelectorDebug }) => {
								updateAmazonSelectorDebug(
									document,
									extractedCards,
									failedCards,
									capturedIds,
								);
							},
						);
					},
					onDebugOverlayClear: () => {
						void import("../src/dev/amazonSelectorDebug").then(
							({ clearAmazonSelectorDebug }) => {
								clearAmazonSelectorDebug(document);
							},
						);
					},
				};
			},
		});
	},
});
