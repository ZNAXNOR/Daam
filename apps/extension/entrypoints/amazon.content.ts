import { AmazonInAdapter } from "../src/adapters/amazonIn";
import { loadSelectors } from "../src/config/selectorLoader";
import {
	startMarketplaceRuntime,
	type MarketplaceDevHooks,
} from "../src/harvesting/marketplaceRuntime";

export default defineContentScript({
	matches: ["*://*.amazon.in/*"],
	async main() {
		const adapter = new AmazonInAdapter();

		await startMarketplaceRuntime(() => adapter, {
			enableCarouselsOnListing: (url) =>
				/^\/gp\/bestsellers(?:\/|$)/i.test(url.pathname),
			getSelectorConfig: async () => (await loadSelectors()).amazon_in,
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
