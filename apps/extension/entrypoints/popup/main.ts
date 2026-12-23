import {
	createDaamMonogramSvg,
	DAAM_APP_URL,
	DAAM_ENABLED_STORES_STORAGE_KEY,
	DAAM_POPUP_CATEGORY_STORAGE_KEY,
	DAAM_THEME_STORAGE_KEY,
	DEFAULT_ENABLED_STORE_IDS,
	detectActiveStoreFromUrl,
	isStoreCategoryId,
	normalizeEnabledStores,
	normalizeTheme,
	STORE_CATEGORIES,
	type DaamTheme,
	type StoreCategoryDefinition,
	type StoreCategoryId,
	type StoreDefinition,
	type StoreId,
} from "../../src/config/stores";
import { el } from "../../src/ui/primitives/dom";
import "./style.css";

interface PopupState {
	theme: DaamTheme;
	activeCategoryId: StoreCategoryId;
	enabledStoreIds: Set<StoreId>;
	activeStoreLabel: string | null;
	launching: boolean;
}

const SELECTOR_DEBUG_KEY = "daam_selector_debug_enabled";
const USER_CONTRIBUTIONS_KEY = "daam_user_contributions";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) {
	throw new Error("Popup root not found.");
}

function createSearchIconSvg(): SVGSVGElement {
	const ns = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(ns, "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("fill", "none");
	svg.setAttribute("stroke", "currentColor");
	svg.setAttribute("stroke-width", "2.2");
	svg.setAttribute("stroke-linecap", "round");
	svg.setAttribute("stroke-linejoin", "round");
	svg.setAttribute("aria-hidden", "true");
	const circle = document.createElementNS(ns, "circle");
	circle.setAttribute("cx", "11");
	circle.setAttribute("cy", "11");
	circle.setAttribute("r", "7");
	const path = document.createElementNS(ns, "path");
	path.setAttribute("d", "m20 20-3.5-3.5");
	svg.append(circle, path);
	return svg;
}

function createCheckIconSvg(): SVGSVGElement {
	const ns = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(ns, "svg");
	svg.setAttribute("class", "daam-chip-check");
	svg.setAttribute("viewBox", "0 0 16 16");
	svg.setAttribute("fill", "none");
	svg.setAttribute("stroke", "currentColor");
	svg.setAttribute("stroke-width", "2.2");
	svg.setAttribute("stroke-linecap", "round");
	svg.setAttribute("stroke-linejoin", "round");
	svg.setAttribute("aria-hidden", "true");
	const path = document.createElementNS(ns, "path");
	path.setAttribute("d", "M3.5 8.5 6.5 11.5 12.5 5");
	svg.append(path);
	return svg;
}

const state: PopupState = {
	theme: "light",
	activeCategoryId: "ecommerce",
	enabledStoreIds: new Set<StoreId>(DEFAULT_ENABLED_STORE_IDS),
	activeStoreLabel: null,
	launching: false,
};

const activePillText = el("span", { textContent: "Ready" });
const activePill = el(
	"span",
	{ className: "daam-active-pill", "data-active": "false", title: "Active store tab" },
	el("span", { className: "daam-active-dot", "aria-hidden": "true" }),
	activePillText,
);

const brandLink = el(
	"a",
	{
		className: "daam-brand",
		href: DAAM_APP_URL,
		target: "_blank",
		rel: "noopener noreferrer",
		"aria-label": "Daam",
	},
	createDaamMonogramSvg("daam-monogram"),
	el("span", { className: "daam-wordmark", textContent: "Daam" }),
);

const searchInput = el("input", {
	id: "daam-search-input",
	className: "daam-search-input",
	type: "search",
	placeholder: "Search across 2 stores...",
	"aria-label": "Search query across selected stores",
});

const searchSubmit = el(
	"button",
	{
		type: "submit",
		className: "btn-dark-pill",
		id: "daam-search-submit",
		"aria-label": "Search selected stores",
	},
	createSearchIconSvg(),
);

const searchShell = el(
	"div",
	{ className: "daam-search-shell", id: "daam-search-shell" },
	searchInput,
	searchSubmit,
);

const searchForm = el(
	"form",
	{ className: "daam-search-form", id: "daam-search-form", autocomplete: "off" },
	searchShell,
);

const searchCaption = el("p", {
	className: "daam-search-caption",
	id: "daam-search-caption",
	"aria-live": "polite",
	textContent: "Opens 2 selected store tabs",
});

const searchBlock = el("div", { className: "daam-search-block" }, searchForm, searchCaption);

const tabsContainer = el("div", {
	className: "daam-tabs",
	role: "tablist",
	"aria-label": "Store categories",
	id: "daam-category-tabs",
});

const countLabel = el("span", {
	className: "daam-count-label",
	id: "daam-count-label",
	textContent: "2 of 2 selected",
});

const toggleAllBtn = el("button", {
	type: "button",
	className: "daam-text-btn",
	id: "daam-toggle-all",
	textContent: "Clear all",
});

const chipsGrid = el("div", {
	className: "daam-chips-grid",
	id: "daam-chips-grid",
});

// Quiet no-op button in consumer popup (no redirect).
const reportButton = el("button", {
	type: "button",
	className: "daam-footer-link",
	id: "daam-report-link",
	textContent: "Report issue",
});

const openAppLink = el("a", {
	className: "btn-light-pill",
	id: "daam-open-app-link",
	href: DAAM_APP_URL,
	target: "_blank",
	rel: "noopener noreferrer",
	textContent: "Open Daam ↗",
});

const popupMain = el(
	"main",
	{ className: "daam-popup", "aria-label": "Daam Search Hub" },
	el("header", { className: "daam-header" }, brandLink, activePill),
	searchBlock,
	tabsContainer,
	el(
		"section",
		{ className: "daam-stores-section", "aria-label": "Store selection" },
		el("div", { className: "daam-stores-meta" }, countLabel, toggleAllBtn),
		chipsGrid,
	),
	el("footer", { className: "daam-footer" }, reportButton, openAppLink),
);

let devSyncLabel: HTMLSpanElement | null = null;
let devContribLabel: HTMLSpanElement | null = null;
let devDebugCheckbox: HTMLInputElement | null = null;

if (import.meta.env.DEV) {
	devSyncLabel = el("span", { textContent: "Idle" });
	devContribLabel = el("span", { textContent: "0 by you" });
	devDebugCheckbox = el("input", { type: "checkbox" });
	devDebugCheckbox.addEventListener("change", () => {
		if (devDebugCheckbox) {
			void browser.storage.local.set({ [SELECTOR_DEBUG_KEY]: devDebugCheckbox.checked });
		}
	});
	const fetchBtn = el("button", {
		type: "button",
		className: "daam-dev-btn",
		textContent: "Fetch Page",
	});
	fetchBtn.addEventListener("click", () => {
		if (devSyncLabel) {
			devSyncLabel.textContent = "Fetching...";
		}
		void browser.runtime
			.sendMessage({ type: "TRIGGER_MANUAL_FETCH" })
			.then(() => {
				if (devSyncLabel) {
					devSyncLabel.textContent = "Fetch requested";
				}
			})
			.catch(() => {
				if (devSyncLabel) {
					devSyncLabel.textContent = "Fetch failed";
				}
			});
	});
	popupMain.append(
		el(
			"details",
			{ className: "daam-dev-panel" },
			el("summary", { className: "daam-dev-summary", textContent: "Dev tools" }),
			el(
				"div",
				{ className: "daam-dev-body" },
				el("div", { className: "daam-dev-row" }, fetchBtn, devContribLabel),
				el(
					"div",
					{ className: "daam-dev-row" },
					el(
						"label",
						{ className: "daam-dev-toggle" },
						devDebugCheckbox,
						el("span", { textContent: "Show selector outlines" }),
					),
					devSyncLabel,
				),
			),
		),
	);
}

app.replaceChildren(popupMain);

function getActiveCategory(): StoreCategoryDefinition {
	return (
		STORE_CATEGORIES.find((cat) => cat.id === state.activeCategoryId) ??
		STORE_CATEGORIES[0]!
	);
}

function getSelectedStoresInCategory(): StoreDefinition[] {
	const category = getActiveCategory();
	return category.stores.filter((store) => state.enabledStoreIds.has(store.id));
}

function applyTheme(nextTheme: DaamTheme): void {
	state.theme = nextTheme;
	document.documentElement.setAttribute("data-theme", nextTheme);
}

function applyActiveStoreIndicator(label: string | null): void {
	state.activeStoreLabel = label;
	if (label) {
		activePill.setAttribute("data-active", "true");
		activePillText.textContent = `Active on ${label}`;
	} else {
		activePill.setAttribute("data-active", "false");
		activePillText.textContent = "Ready";
	}
}

function shakeSearchShell(): void {
	searchShell.classList.remove("is-shaking");
	void searchShell.offsetWidth;
	searchShell.classList.add("is-shaking");
	searchInput.focus();
}

function persistEnabledStores(): void {
	void browser.storage.local.set({
		[DAAM_ENABLED_STORES_STORAGE_KEY]: Array.from(state.enabledStoreIds),
	});
}

function renderTabs(): void {
	tabsContainer.replaceChildren();
	for (const category of STORE_CATEGORIES) {
		const btn = el("button", {
			type: "button",
			className: "daam-tab",
			role: "tab",
			"aria-selected": String(category.id === state.activeCategoryId),
			textContent: category.label,
		});
		btn.addEventListener("click", () => {
			if (state.activeCategoryId === category.id) {
				return;
			}
			state.activeCategoryId = category.id;
			void browser.storage.local.set({
				[DAAM_POPUP_CATEGORY_STORAGE_KEY]: category.id,
			});
			renderTabs();
			renderStores();
		});
		tabsContainer.append(btn);
	}
}

function updateSummary(): void {
	const category = getActiveCategory();
	const total = category.stores.length;
	const selectedCount = getSelectedStoresInCategory().length;
	const storeWord = selectedCount === 1 ? "store" : "stores";

	countLabel.textContent = `${selectedCount} of ${total} selected`;
	toggleAllBtn.textContent = selectedCount === total ? "Clear all" : "Select all";
	searchInput.placeholder =
		selectedCount > 0
			? `Search across ${selectedCount} ${storeWord}...`
			: "Select at least 1 store...";
	searchCaption.textContent =
		selectedCount > 0
			? `Opens ${selectedCount} selected store ${selectedCount === 1 ? "tab" : "tabs"}`
			: "Select at least 1 store";
	searchCaption.setAttribute("data-empty", String(selectedCount === 0));
}

function renderStores(): void {
	const category = getActiveCategory();
	chipsGrid.replaceChildren();

	for (const store of category.stores) {
		const isPressed = state.enabledStoreIds.has(store.id);
		const chip = el(
			"button",
			{
				type: "button",
				className: "daam-chip",
				"data-store-id": store.id,
				"aria-pressed": String(isPressed),
			},
			createCheckIconSvg(),
			el("span", { textContent: store.name }),
		);
		chip.addEventListener("click", () => {
			const nextSelected = !state.enabledStoreIds.has(store.id);
			if (nextSelected) {
				state.enabledStoreIds.add(store.id);
			} else {
				state.enabledStoreIds.delete(store.id);
			}
			chip.setAttribute("aria-pressed", String(nextSelected));
			persistEnabledStores();
			updateSummary();
		});
		chipsGrid.append(chip);
	}

	updateSummary();
}

function sendMessageWithTimeout<T>(message: unknown, timeoutMs: number): Promise<T | null> {
	return new Promise((resolve) => {
		let settled = false;
		const finish = (value: T | null): void => {
			if (!settled) {
				settled = true;
				window.clearTimeout(timer);
				resolve(value);
			}
		};
		const timer = window.setTimeout(() => finish(null), timeoutMs);
		try {
			browser.runtime
				.sendMessage(message)
				.then((response) => finish((response as T) ?? null))
				.catch(() => finish(null));
		} catch {
			finish(null);
		}
	});
}

async function launchTabsDirectly(query: string, urls: string[]): Promise<void> {
	const tabIds: number[] = [];
	for (let index = 0; index < urls.length; index += 1) {
		if (index > 0) {
			await new Promise((resolve) => setTimeout(resolve, 300));
		}
		const url = urls[index];
		if (!url) {
			continue;
		}
		try {
			const tab = await browser.tabs.create({ url, active: false });
			if (typeof tab.id === "number") {
				tabIds.push(tab.id);
			}
		} catch {
			// Continue opening remaining tabs.
		}
	}
	if (tabIds.length > 0 && typeof browser.tabs.group === "function") {
		try {
			const hasTabGroups =
				typeof browser.permissions?.contains === "function"
					? await browser.permissions.contains({ permissions: ["tabGroups"] }).catch(() => false)
					: false;
			if (hasTabGroups) {
				const groupId = await browser.tabs.group({
					tabIds: tabIds as [number, ...number[]],
				});
				const tabGroupsApi = (
					browser as typeof browser & {
						tabGroups?: {
							update: (
								groupId: number,
								updateProperties: { title?: string; color?: string },
							) => Promise<unknown>;
						};
					}
				).tabGroups;
				if (tabGroupsApi?.update) {
					await tabGroupsApi.update(groupId, {
						title: `Daam · ${query}`,
						color: "grey",
					});
				}
			}
		} catch {
			// Grouping is optional if permission is not granted or window rejects it.
		}
	}
}

async function launchMarketplaceSearch(query: string, urls: string[]): Promise<void> {
	if (state.launching) {
		return;
	}
	state.launching = true;
	searchSubmit.disabled = true;

	try {
		// Wait briefly for the SW immediate ACK; fall back directly if SW is unavailable/aborted.
		const ack = await sendMessageWithTimeout<{ accepted?: boolean; launched?: number }>(
			{
				type: "LAUNCH_MARKETPLACE_SEARCH",
				query,
				urls,
			},
			900,
		);
		const handledBySw =
			ack?.accepted === true || (typeof ack?.launched === "number" && ack.launched > 0);
		if (!handledBySw) {
			await launchTabsDirectly(query, urls);
		}
		window.close();
	} finally {
		state.launching = false;
		searchSubmit.disabled = false;
	}
}

searchShell.addEventListener("animationend", () => {
	searchShell.classList.remove("is-shaking");
});

toggleAllBtn.addEventListener("click", () => {
	const category = getActiveCategory();
	const currentSelected = getSelectedStoresInCategory().length;
	const selectAll = currentSelected !== category.stores.length;
	for (const store of category.stores) {
		if (selectAll) {
			state.enabledStoreIds.add(store.id);
		} else {
			state.enabledStoreIds.delete(store.id);
		}
	}
	persistEnabledStores();
	renderStores();
});

searchForm.addEventListener("submit", (event) => {
	event.preventDefault();
	const query = searchInput.value.trim();
	const selectedStores = getSelectedStoresInCategory();
	if (!query || selectedStores.length === 0) {
		shakeSearchShell();
		return;
	}
	const urls = selectedStores.map((store) => store.buildUrl(query));
	void launchMarketplaceSearch(query, urls);
});

browser.storage.onChanged.addListener((changes, areaName) => {
	if (areaName !== "local") {
		return;
	}
	if (changes[DAAM_THEME_STORAGE_KEY]) {
		applyTheme(normalizeTheme(changes[DAAM_THEME_STORAGE_KEY].newValue));
	}
	if (changes[DAAM_ENABLED_STORES_STORAGE_KEY]) {
		state.enabledStoreIds = new Set(
			normalizeEnabledStores(changes[DAAM_ENABLED_STORES_STORAGE_KEY].newValue),
		);
		renderStores();
	}
	if (import.meta.env.DEV && changes[USER_CONTRIBUTIONS_KEY] && devContribLabel) {
		const count = changes[USER_CONTRIBUTIONS_KEY].newValue;
		devContribLabel.textContent = `${typeof count === "number" ? count : 0} by you`;
	}
	if (import.meta.env.DEV && changes.daam_sync_status && devSyncLabel) {
		const status = changes.daam_sync_status.newValue as { stage?: string } | undefined;
		devSyncLabel.textContent = status?.stage ?? "Idle";
	}
});

async function hydratePopup(): Promise<void> {
	const keysToRead = [
		DAAM_THEME_STORAGE_KEY,
		DAAM_ENABLED_STORES_STORAGE_KEY,
		DAAM_POPUP_CATEGORY_STORAGE_KEY,
		...(import.meta.env.DEV ? [SELECTOR_DEBUG_KEY, USER_CONTRIBUTIONS_KEY, "daam_sync_status"] : []),
	];

	try {
		const stored = await browser.storage.local.get(keysToRead);
		applyTheme(normalizeTheme(stored[DAAM_THEME_STORAGE_KEY]));
		state.enabledStoreIds = new Set(
			normalizeEnabledStores(stored[DAAM_ENABLED_STORES_STORAGE_KEY]),
		);
		if (isStoreCategoryId(stored[DAAM_POPUP_CATEGORY_STORAGE_KEY])) {
			state.activeCategoryId = stored[DAAM_POPUP_CATEGORY_STORAGE_KEY];
		}
		if (import.meta.env.DEV) {
			if (devDebugCheckbox) {
				devDebugCheckbox.checked = stored[SELECTOR_DEBUG_KEY] === true;
			}
			if (devContribLabel) {
				const count = stored[USER_CONTRIBUTIONS_KEY];
				devContribLabel.textContent = `${typeof count === "number" ? count : 0} by you`;
			}
			if (devSyncLabel) {
				const status = stored.daam_sync_status as { stage?: string } | undefined;
				devSyncLabel.textContent = status?.stage ?? "Idle";
			}
		}
	} catch {
		applyTheme("light");
	}

	try {
		const [activeTab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
		applyActiveStoreIndicator(detectActiveStoreFromUrl(activeTab?.url));
	} catch {
		applyActiveStoreIndicator(null);
	}

	renderTabs();
	renderStores();
	searchInput.focus();
}

renderTabs();
renderStores();
void hydratePopup();
