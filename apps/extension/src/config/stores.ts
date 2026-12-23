export type DaamTheme = "light" | "dark";

export type StoreCategoryId = "ecommerce" | "quick-commerce" | "pharma" | "lab-tests";

export type StoreId =
	| "amazon"
	| "flipkart"
	| "zepto"
	| "instamart"
	| "blinkit"
	| "bigbasket"
	| "flipkart-minutes"
	| "amazon-now"
	| "tata-1mg-pharma"
	| "pharmeasy-pharma"
	| "truemeds-pharma"
	| "netmeds"
	| "tata-1mg-labs"
	| "pharmeasy-labs"
	| "orangelabs";

export interface StoreDefinition {
	id: StoreId;
	name: string;
	buildUrl: (query: string) => string;
}

export interface StoreCategoryDefinition {
	id: StoreCategoryId;
	label: string;
	defaultSelected: readonly StoreId[];
	stores: readonly StoreDefinition[];
}

export const DAAM_APP_URL = (import.meta.env.WXT_API_URL ?? "http://localhost:3000").replace(
	/\/$/,
	"",
);

// Shared chrome.storage.local keys synchronized 1:1 with daam-bridge.content.ts
export const DAAM_THEME_STORAGE_KEY = "daam-theme";
export const DAAM_ENABLED_STORES_STORAGE_KEY = "daam_enabled_stores";
export const DAAM_POPUP_CATEGORY_STORAGE_KEY = "daam-popup-category";

export const STORE_CATEGORIES: readonly StoreCategoryDefinition[] = [
	{
		id: "ecommerce",
		label: "E-commerce",
		defaultSelected: ["amazon", "flipkart"],
		stores: [
			{
				id: "amazon",
				name: "Amazon",
				buildUrl: (q) => `https://www.amazon.in/s?k=${encodeURIComponent(q)}`,
			},
			{
				id: "flipkart",
				name: "Flipkart",
				buildUrl: (q) => `https://www.flipkart.com/search?q=${encodeURIComponent(q)}`,
			},
		],
	},
	{
		id: "quick-commerce",
		label: "Quick Commerce",
		// Default 4 of 6 selected to avoid opening 6 tabs accidentally.
		defaultSelected: ["zepto", "instamart", "blinkit", "bigbasket"],
		stores: [
			{
				id: "zepto",
				name: "Zepto",
				buildUrl: (q) => `https://www.zeptonow.com/search?query=${encodeURIComponent(q)}`,
			},
			{
				id: "instamart",
				name: "Instamart",
				buildUrl: (q) =>
					`https://www.swiggy.com/instamart/search?custom_back=true&query=${encodeURIComponent(q)}`,
			},
			{
				id: "blinkit",
				name: "Blinkit",
				buildUrl: (q) => `https://blinkit.com/s/?q=${encodeURIComponent(q)}`,
			},
			{
				id: "bigbasket",
				name: "BigBasket",
				buildUrl: (q) => `https://www.bigbasket.com/ps/?q=${encodeURIComponent(q)}`,
			},
			{
				id: "flipkart-minutes",
				name: "Flipkart Minutes",
				// Flipkart Minutes expects an encoded originalUrl whose query uses '+' for spaces.
				buildUrl: (q) => {
					const inner = `/search?q=${encodeURIComponent(q).replace(/%20/g, "+")}&marketplace=HYPERLOCAL`;
					return `https://www.flipkart.com/flipkart-minutes-store?marketplace=HYPERLOCAL&originalUrl=${encodeURIComponent(inner)}`;
				},
			},
			{
				id: "amazon-now",
				name: "Amazon Now",
				// Live Amazon Tez search URLs double-encode searchKeyword.
				buildUrl: (q) =>
					`https://www.amazon.in/tez/browse/search?qcbrand=qqfsWw9RkO&searchKeyword=${encodeURIComponent(encodeURIComponent(q))}`,
			},
		],
	},
	{
		id: "pharma",
		label: "Pharma",
		defaultSelected: ["tata-1mg-pharma", "pharmeasy-pharma"],
		stores: [
			{
				id: "tata-1mg-pharma",
				name: "Tata 1mg",
				buildUrl: (q) => `https://www.1mg.com/search/all?name=${encodeURIComponent(q)}`,
			},
			{
				id: "pharmeasy-pharma",
				name: "PharmEasy",
				buildUrl: (q) => `https://pharmeasy.in/search/all?name=${encodeURIComponent(q)}`,
			},
			{
				id: "truemeds-pharma",
				name: "Truemeds",
				buildUrl: (q) => `https://www.truemeds.in/search/${encodeURIComponent(q)}`,
			},
			{
				id: "netmeds",
				name: "Netmeds",
				buildUrl: (q) => `https://www.netmeds.com/products?q=${encodeURIComponent(q)}`,
			},
		],
	},
	{
		id: "lab-tests",
		label: "Lab Tests",
		defaultSelected: ["tata-1mg-labs", "pharmeasy-labs"],
		stores: [
			{
				id: "tata-1mg-labs",
				name: "Tata 1mg",
				// Hash handoff consumed by lab-autofill.content.ts after SPA hydration.
				buildUrl: (q) => `https://www.1mg.com/labs/#daam_q=${encodeURIComponent(q)}`,
			},
			{
				id: "pharmeasy-labs",
				name: "PharmEasy",
				buildUrl: (q) =>
					`https://pharmeasy.in/diagnostics/search/all?q=${encodeURIComponent(q)}`,
			},
			{
				id: "orangelabs",
				name: "OrangeLabs",
				// City-slugged modal + hash handoff consumed by lab-autofill.content.ts.
				buildUrl: (q) =>
					`https://www.orangehealth.in/lab-tests-mumbai?search=test#daam_q=${encodeURIComponent(q)}`,
			},
		],
	},
];

export const ALL_STORE_IDS: readonly StoreId[] = STORE_CATEGORIES.flatMap((category) =>
	category.stores.map((store) => store.id),
);

export const VALID_STORE_ID_SET: ReadonlySet<StoreId> = new Set(ALL_STORE_IDS);

export const DEFAULT_ENABLED_STORE_IDS: readonly StoreId[] = STORE_CATEGORIES.flatMap(
	(category) => [...category.defaultSelected],
);

export function normalizeTheme(value: unknown): DaamTheme {
	return value === "dark" ? "dark" : "light";
}

export function isStoreId(value: unknown): value is StoreId {
	return typeof value === "string" && VALID_STORE_ID_SET.has(value as StoreId);
}

export function isStoreCategoryId(value: unknown): value is StoreCategoryId {
	return STORE_CATEGORIES.some((category) => category.id === value);
}

/**
 * Returns canonical enabled store IDs from storage. When unset or malformed,
 * falls back to sensible defaults; when explicitly stored as an array (even []),
 * honors the user's choice.
 */
export function normalizeEnabledStores(value: unknown): StoreId[] {
	if (!Array.isArray(value)) {
		return [...DEFAULT_ENABLED_STORE_IDS];
	}
	const unique = new Set<StoreId>();
	for (const entry of value) {
		if (isStoreId(entry)) {
			unique.add(entry);
		}
	}
	return Array.from(unique);
}

export function detectActiveStoreFromUrl(urlString: string | undefined): string | null {
	if (!urlString) {
		return null;
	}
	let parsed: URL;
	try {
		parsed = new URL(urlString);
	} catch {
		return null;
	}
	const host = parsed.hostname.toLowerCase();
	const path = parsed.pathname.toLowerCase();

	if (host === "amazon.in" || host.endsWith(".amazon.in")) {
		return path.startsWith("/tez/") ? "Amazon Now" : "Amazon.in";
	}
	if (host === "flipkart.com" || host.endsWith(".flipkart.com")) {
		const isMinutes =
			path.includes("flipkart-minutes") ||
			parsed.searchParams.get("marketplace")?.toUpperCase() === "HYPERLOCAL";
		return isMinutes ? "Flipkart Minutes" : "Flipkart";
	}
	if (host === "zeptonow.com" || host.endsWith(".zeptonow.com")) {
		return "Zepto";
	}
	if (
		(host === "swiggy.com" || host.endsWith(".swiggy.com")) &&
		path.startsWith("/instamart")
	) {
		return "Instamart";
	}
	if (host === "blinkit.com" || host.endsWith(".blinkit.com")) {
		return "Blinkit";
	}
	if (host === "bigbasket.com" || host.endsWith(".bigbasket.com")) {
		return "BigBasket";
	}
	if (host === "1mg.com" || host.endsWith(".1mg.com")) {
		return path.startsWith("/labs") ? "Tata 1mg Labs" : "Tata 1mg";
	}
	if (host === "pharmeasy.in" || host.endsWith(".pharmeasy.in")) {
		return path.startsWith("/diagnostics") ? "PharmEasy Labs" : "PharmEasy";
	}
	if (host === "truemeds.in" || host.endsWith(".truemeds.in")) {
		return "Truemeds";
	}
	if (host === "netmeds.com" || host.endsWith(".netmeds.com")) {
		return "Netmeds";
	}
	if (host === "orangehealth.in" || host.endsWith(".orangehealth.in")) {
		return "OrangeLabs";
	}
	if (host === "croma.com" || host.endsWith(".croma.com")) {
		return "Croma";
	}
	if (host === "reliancedigital.in" || host.endsWith(".reliancedigital.in")) {
		return "Reliance Digital";
	}
	return null;
}

export function buildStoreFallbackSearchUrl(marketplace: string, title: string): string {
	const key = marketplace.trim().toLowerCase();
	const q = encodeURIComponent(title.trim());
	if (key.includes("flipkart")) {
		return `https://www.flipkart.com/search?q=${q}`;
	}
	if (key.includes("croma")) {
		return `https://www.croma.com/searchB?q=${q}%3Arelevance`;
	}
	if (key.includes("reliance")) {
		return `https://www.reliancedigital.in/search?q=${q}`;
	}
	if (key.includes("zepto")) {
		return `https://www.zeptonow.com/search?query=${q}`;
	}
	if (key.includes("blinkit")) {
		return `https://blinkit.com/s/?q=${q}`;
	}
	if (key.includes("instamart") || key.includes("swiggy")) {
		return `https://www.swiggy.com/instamart/search?custom_back=true&query=${q}`;
	}
	if (key.includes("bigbasket")) {
		return `https://www.bigbasket.com/ps/?q=${q}`;
	}
	if (key.includes("1mg")) {
		return `https://www.1mg.com/search/all?name=${q}`;
	}
	if (key.includes("pharmeasy")) {
		return `https://pharmeasy.in/search/all?name=${q}`;
	}
	if (key.includes("truemeds")) {
		return `https://www.truemeds.in/search/${q}`;
	}
	if (key.includes("netmeds")) {
		return `https://www.netmeds.com/products?q=${q}`;
	}
	if (key.includes("orange")) {
		return `https://www.orangehealth.in/lab-tests-mumbai?search=test#daam_q=${q}`;
	}
	return `https://www.amazon.in/s?k=${q}`;
}

/**
 * Playfair-style "D" monogram with 3-segment downward zigzag and dot nested
 * strictly inside the hollow counter.
 */
export function createDaamMonogramSvg(className?: string): SVGSVGElement {
	const ns = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(ns, "svg");
	svg.setAttribute("viewBox", "0 0 36 36");
	svg.setAttribute("fill", "none");
	svg.setAttribute("xmlns", ns);
	svg.setAttribute("aria-hidden", "true");
	if (className) {
		svg.setAttribute("class", className);
	}

	const path = document.createElementNS(ns, "path");
	path.setAttribute("fill-rule", "evenodd");
	path.setAttribute("clip-rule", "evenodd");
	path.setAttribute(
		"d",
		"M4 4.2H18C27.2 4.2 32.5 9.8 32.5 18C32.5 26.2 27.2 31.8 18 31.8H4V30.6C5.5 30.6 6.2 29.8 6.2 28.2V7.8C6.2 6.2 5.5 5.4 4 5.4V4.2ZM10.8 5.5V30.5H17.6C23.8 30.5 27.7 25.8 27.7 18C27.7 10.2 23.8 5.5 17.6 5.5H10.8Z",
	);
	path.setAttribute("fill", "currentColor");

	const polyline = document.createElementNS(ns, "polyline");
	polyline.setAttribute("points", "13.5,13.5 16.9,18.8 19.7,15.4 22.9,22.8");
	polyline.setAttribute("stroke", "currentColor");
	polyline.setAttribute("stroke-width", "2");
	polyline.setAttribute("stroke-linecap", "round");
	polyline.setAttribute("stroke-linejoin", "round");

	const dot = document.createElementNS(ns, "circle");
	dot.setAttribute("cx", "22.9");
	dot.setAttribute("cy", "22.8");
	dot.setAttribute("r", "1.8");
	dot.setAttribute("fill", "currentColor");

	svg.append(path, polyline, dot);
	return svg;
}
