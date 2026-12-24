export interface StaticTapConfig {
	siteKey: string;
	hosts: readonly string[];
	pathPrefix?: string;
	channelToken: string;
	hydrationGlobals: readonly string[];
	urlAllowPatterns: readonly string[];
}

export const STATIC_TAP_CONFIGS: readonly StaticTapConfig[] = [
	{
		siteKey: "flipkart",
		hosts: ["flipkart.com"],
		channelToken: "daam-flipkart-bridge-v1",
		hydrationGlobals: ["__INITIAL_STATE__"],
		urlAllowPatterns: ["/api/\\d+/page/fetch\\b", "/api/\\d+/product/"],
	},
	{
		siteKey: "zepto",
		hosts: ["zeptonow.com", "zepto.com"],
		channelToken: "daam-zepto-bridge-v1",
		hydrationGlobals: ["__NEXT_DATA__"],
		urlAllowPatterns: [
			"/search-federator-service/api/v1/search",
			"/user-search-service/api/v3/search",
			"/api/v3/search",
			"/api/v1/inventory/catalogue",
			"/api/v2/product",
			"/product-service/api/",
			"/catalog-service/api/",
		],
	},
	{
		siteKey: "instamart",
		hosts: ["swiggy.com"],
		pathPrefix: "/instamart",
		channelToken: "daam-instamart-bridge-v1",
		hydrationGlobals: ["___INITIAL_STATE__", "__NEXT_DATA__"],
		urlAllowPatterns: [
			"/api/instamart/search",
			"/api/instamart/home",
			"/api/instamart/category-listing",
			"/api/instamart/item/",
		],
	},
	{
		siteKey: "blinkit",
		hosts: ["blinkit.com"],
		channelToken: "daam-blinkit-bridge-v1",
		hydrationGlobals: ["__NEXT_DATA__"],
		urlAllowPatterns: ["/v1/layout/", "/v2/listing/", "/v1/prn/", "/v6/product/"],
	},
	{
		siteKey: "bigbasket",
		hosts: ["bigbasket.com"],
		channelToken: "daam-bigbasket-bridge-v1",
		hydrationGlobals: ["__NEXT_DATA__"],
		urlAllowPatterns: [
			"/listing-svc/v2/products",
			"/pd-svc/",
			"/ui-svc/v1/page/",
		],
	},
	{
		siteKey: "tata_1mg",
		hosts: ["1mg.com"],
		channelToken: "daam-tata_1mg-bridge-v1",
		hydrationGlobals: ["__NEXT_DATA__", "__PRELOADED_STATE__"],
		urlAllowPatterns: [
			"/pharmacy_api_gateway/",
			"/pwa-api/api/v4/",
			"/labs/api/",
		],
	},
	{
		siteKey: "pharmeasy",
		hosts: ["pharmeasy.in"],
		channelToken: "daam-pharmeasy-bridge-v1",
		hydrationGlobals: ["__NEXT_DATA__"],
		urlAllowPatterns: [
			"/api/search/",
			"/api/diagnostics/",
			"/api/productDetails/",
		],
	},
	{
		siteKey: "truemeds",
		hosts: ["truemeds.in"],
		channelToken: "daam-truemeds-bridge-v1",
		hydrationGlobals: ["__NEXT_DATA__"],
		urlAllowPatterns: [
			"/ProductService/",
			"/SearchService/",
			"/LabTestService/",
		],
	},
	{
		siteKey: "netmeds",
		hosts: ["netmeds.com"],
		channelToken: "daam-netmeds-bridge-v1",
		hydrationGlobals: ["__NEXT_DATA__", "__INITIAL_STATE__"],
		urlAllowPatterns: ["/mst/rest/v1/", "/ext/search"],
	},
	{
		siteKey: "orange_health",
		hosts: ["orangehealth.in"],
		channelToken: "daam-orange_health-bridge-v1",
		hydrationGlobals: ["__NEXT_DATA__"],
		urlAllowPatterns: ["/api/v1/tests", "/api/v1/packages", "/api/v1/search"],
	},
];

export function findTapConfigForLocation(
	hostname: string,
	pathname: string,
): StaticTapConfig | null {
	const lower = hostname.toLowerCase();
	for (const config of STATIC_TAP_CONFIGS) {
		const hostMatches = config.hosts.some(
			(domain) => lower === domain || lower.endsWith(`.${domain}`),
		);
		if (!hostMatches) {
			continue;
		}
		if (config.pathPrefix && !pathname.startsWith(config.pathPrefix)) {
			continue;
		}
		return config;
	}
	return null;
}
