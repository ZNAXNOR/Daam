import {
	AlertTriangle,
	CheckCircle2,
	ExternalLink,
	Flag,
	Globe,
	HelpCircle,
	Lightbulb,
	RefreshCw,
	Search,
	ShieldBan,
	createElement,
	type IconNode,
} from "lucide";
import type { StatsResponse } from "@daam/contracts";
import van from "vanjs-core";
import type { PageDiagnostic, PageDiagnosticState } from "../../src/diagnostics";
import { isPageDiagnostic } from "../../src/diagnostics";
import "./style.css";

interface SyncStatus {
	stage: "idle" | "pushing" | "pushed" | "error";
	message?: string;
	updatedAt: number;
}

interface PopupModel {
	diagnostic: PageDiagnostic | null;
	syncStatus?: SyncStatus;
	error?: string;
}

const USER_CONTRIBUTIONS_KEY = "daam_user_contributions";
const SELECTORS_CACHE_KEY = "daam_selectors_cache";
const EXCLUSIONS_CACHE_KEY = "daam_exclusions_cache";
const SELECTOR_DEBUG_KEY = "daam_selector_debug_enabled";

interface ReportAction {
	label: string;
	icon: IconNode;
	hidden: boolean;
	disabled: boolean;
	url?: string;
}

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) {
	throw new Error("Popup root not found.");
}

const model = van.state<PopupModel>({ diagnostic: null });
const loading = van.state(true);
const selectorDebugEnabled = van.state(false);
const localContributions = van.state(0);
const globalStats = van.state<StatsResponse | null>(null);
const { main, header, div, span, button, footer, section, label, input } = van.tags;
let disposed = false;

window.addEventListener("pagehide", () => {
	disposed = true;
});
window.addEventListener("unload", () => {
	disposed = true;
});

function icon(node: IconNode, className = ""): SVGElement {
	const svg = createElement(node, {
		width: 16,
		height: 16,
		stroke: "currentColor",
		"stroke-width": 2,
	});
	svg.setAttribute("aria-hidden", "true");
	if (className) {
		svg.setAttribute("class", className);
	}
	return svg;
}

function stateIcon(state: PageDiagnosticState | null): IconNode {
	switch (state) {
		case "excluded":
			return ShieldBan;
		case "other_domain":
			return Globe;
		case "search":
			return Search;
		case "product_ok":
			return CheckCircle2;
		case "product_failed":
			return AlertTriangle;
		default:
			return HelpCircle;
	}
}

function stateLabel(diagnostic: PageDiagnostic | null): string {
	if (!diagnostic) {
		return "Checking active page";
	}
	switch (diagnostic.state) {
		case "excluded":
			return "Excluded page";
		case "other_domain":
			return "Site not supported";
		case "search":
			return "Listing / search results";
		case "product_ok":
			return "Product detected";
		case "product_failed":
			return "Price extraction failed";
		default:
			return "Page not confirmed";
	}
}

function makeManualIssueUrl(diagnostic: PageDiagnostic): string {
	const page = (() => {
		try {
			const url = new URL(diagnostic.url);
			return `${url.origin}${url.pathname}`;
		} catch {
			return diagnostic.url;
		}
	})();
	const issue = new URL("https://github.com/ZNAXNOR/Daam/issues/new");
	let title: string;
	let body: string;
	let label: string | null = null;
	if (diagnostic.state === "other_domain") {
		title = `Site inclusion request: ${diagnostic.hostname}`;
		body = `Please consider supporting ${diagnostic.hostname}.\n\nPage: ${page}`;
		label = "site-inclusion";
	} else if (diagnostic.state === "unsure") {
		title = `Confirm product page: ${diagnostic.hostname}`;
		body = `Please confirm whether this URL is a product page.\n\nPage: ${page}`;
	} else {
		title =
			`Extractor issue: ${diagnostic.platform ?? "store"} ${diagnostic.asin ?? ""}`.trim();
		body = `Please investigate the product price or missing coupon data.\n\nPage: ${page}\nProduct ID: ${diagnostic.asin ?? "unknown"}`;
	}
	issue.searchParams.set("title", title);
	issue.searchParams.set("body", body);
	if (label) {
		issue.searchParams.set("labels", label);
	}
	return issue.toString();
}

const reportAction = van.derive((): ReportAction => {
	const diagnostic = model.val.diagnostic;
	if (!diagnostic) {
		return { label: "Report", icon: Flag, hidden: false, disabled: true };
	}
	if (diagnostic.state === "excluded") {
		return { label: "Report", icon: Flag, hidden: true, disabled: true };
	}
	if (diagnostic.state === "search") {
		return { label: "Report", icon: Flag, hidden: true, disabled: true };
	}
	if (diagnostic.state === "other_domain") {
		return {
			label: "Request Site Inclusion",
			icon: Globe,
			hidden: false,
			disabled: false,
			url: makeManualIssueUrl(diagnostic),
		};
	}
	if (diagnostic.state === "product_failed") {
		if (
			(diagnostic.issue?.status === "created" || diagnostic.issue?.status === "existing") &&
			diagnostic.issue.issueUrl
		) {
			return {
				label: "View Issue",
				icon: ExternalLink,
				hidden: false,
				disabled: false,
				url: diagnostic.issue.issueUrl,
			};
		}
		return {
			label: "Create Issue",
			icon: Flag,
			hidden: false,
			disabled: false,
			url: makeManualIssueUrl(diagnostic),
		};
	}
	return {
		label: diagnostic.state === "unsure" ? "Create Issue" : "Report",
		icon: Flag,
		hidden: false,
		disabled: false,
		url: makeManualIssueUrl(diagnostic),
	};
});

const footerMessage = van.derive(() => {
	const diagnostic = model.val.diagnostic;
	const syncStatus = model.val.syncStatus;
	if (model.val.error) {
		return model.val.error;
	}
	if (diagnostic?.state === "excluded") {
		return "Excluded page (Cart / Account)";
	}
	if (diagnostic?.issue?.status === "created") {
		return `Issue #${diagnostic.issue.issueNumber} filed`;
	}
	if (diagnostic?.issue?.status === "existing") {
		return "Already reported";
	}
	if (diagnostic?.issue?.status === "failed") {
		return "Auto-report unavailable · Use Create Issue";
	}
	if (syncStatus?.stage === "pushing") {
		return "Pushing data...";
	}
	if (
		syncStatus?.stage === "pushed" &&
		syncStatus.updatedAt &&
		Date.now() - syncStatus.updatedAt < 15_000
	) {
		return syncStatus.message ?? "Thanks for your contribution";
	}
	if (syncStatus?.stage === "error") {
		return syncStatus.message ?? "Sync error";
	}
	switch (diagnostic?.state) {
		case "other_domain":
			return `${diagnostic.hostname} is not supported`;
		case "product_ok":
			return "Ready to check this product";
		case "product_failed":
			return diagnostic.failureReason ?? "Price extraction failed";
		case "search":
			return "Listing page — batch tracking active";
		case "unsure":
			return "Product presence could not be confirmed";
		default:
			return "Ready";
	}
});

const footerIcon = van.derive(() => {
	const diagnostic = model.val.diagnostic;
	const syncStatus = model.val.syncStatus;
	if (diagnostic?.state === "excluded") {
		return ShieldBan;
	}
	if (diagnostic?.issue?.status === "created" || syncStatus?.stage === "pushed") {
		return CheckCircle2;
	}
	if (
		diagnostic?.issue?.status === "failed" ||
		syncStatus?.stage === "error" ||
		model.val.error
	) {
		return AlertTriangle;
	}
	if (syncStatus?.stage === "pushing") {
		return RefreshCw;
	}
	return stateIcon(diagnostic?.state ?? null);
});

const statusClass = van.derive(() => {
	if (loading.val || model.val.syncStatus?.stage === "pushing") {
		return "status-line is-busy";
	}
	if (
		model.val.error ||
		model.val.diagnostic?.issue?.status === "failed" ||
		model.val.syncStatus?.stage === "error" ||
		model.val.diagnostic?.state === "product_failed"
	) {
		return "status-line is-warning";
	}
	if (model.val.diagnostic?.state === "product_ok" || model.val.diagnostic?.state === "search") {
		return "status-line is-success";
	}
	return "status-line";
});

const fetchDisabled = van.derive(() => {
	const state = model.val.diagnostic?.state;
	return loading.val || !state || state === "excluded" || state === "other_domain";
});

const reportClass = van.derive(() =>
	reportAction.val.hidden
		? "action-button report-button is-hidden"
		: "action-button report-button",
);

const contributionLabel = van.derive(() => {
	const localCount = localContributions.val.toLocaleString();
	const stats = globalStats.val;
	return `${localCount} by you${stats ? ` · ${stats.totalProducts.toLocaleString()} total` : ""}`;
});

function isStatsResponse(value: unknown): value is StatsResponse {
	if (
		typeof value !== "object" ||
		value === null ||
		!("totalProducts" in value) ||
		!("totalSnapshots" in value)
	) {
		return false;
	}
	return (
		typeof value.totalProducts === "number" &&
		Number.isSafeInteger(value.totalProducts) &&
		value.totalProducts >= 0 &&
		typeof value.totalSnapshots === "number" &&
		Number.isSafeInteger(value.totalSnapshots) &&
		value.totalSnapshots >= 0
	);
}

async function openUrl(url: string): Promise<void> {
	try {
		await browser.tabs.create({ url });
	} catch {
		model.val = { ...model.val, error: "Could not open the requested page" };
	}
}

async function inspectActiveTab(
	manualFetch = false,
	clearRemoteConfigCache = false,
): Promise<void> {
	if (disposed) {
		return;
	}
	loading.val = true;
	model.val = { ...model.val, error: undefined };
	try {
		if (clearRemoteConfigCache) {
			await browser.storage.local.remove([SELECTORS_CACHE_KEY, EXCLUSIONS_CACHE_KEY]);
		}
		const result: unknown = await browser.runtime.sendMessage({
			type: manualFetch ? "TRIGGER_MANUAL_FETCH" : "INSPECT_ACTIVE_TAB",
		});
		if (disposed) {
			return;
		}
		if (!isPageDiagnostic(result)) {
			throw new Error("The active page could not be classified.");
		}
		model.val = { ...model.val, diagnostic: result };
	} catch {
		if (!disposed) {
			model.val = { ...model.val, error: "Unable to inspect this page" };
		}
	} finally {
		if (!disposed) {
			loading.val = false;
		}
	}
}

const fetchButton = button(
	{
		class: "action-button fetch-button",
		disabled: fetchDisabled,
		onclick: (event: MouseEvent) => void inspectActiveTab(true, event.shiftKey),
	},
	() => icon(RefreshCw, loading.val ? "spin" : ""),
	"Fetch Page",
);

const reportButton = button(
	{
		class: reportClass,
		disabled: van.derive(() => reportAction.val.disabled),
		onclick: () => {
			const action = reportAction.val;
			if (action.url) {
				void openUrl(action.url);
			}
		},
	},
	() => icon(reportAction.val.icon),
	span({ class: "action-label" }, () => reportAction.val.label),
);

const featureButton = button(
	{
		class: "action-button feature-button",
		onclick: () =>
			void openUrl(
				"https://github.com/ZNAXNOR/Daam/issues/new?labels=enhancement&title=Feature+Request%3A+",
			),
	},
	icon(Lightbulb),
	span({ class: "action-label" }, "Request Feature"),
);

const selectorDebugControl = import.meta.env.DEV
	? label(
			{ class: "selector-debug-control" },
			input({
				type: "checkbox",
				checked: selectorDebugEnabled,
				onchange: (event: Event) => {
					const checked = (event.currentTarget as HTMLInputElement).checked;
					selectorDebugEnabled.val = checked;
					void browser.storage.local.set({ [SELECTOR_DEBUG_KEY]: checked });
				},
			}),
			span("Show selector outlines"),
		)
	: null;

van.add(
	app,
	main(
		{ class: import.meta.env.DEV ? "popup is-dev" : "popup" },
		header({ class: "wordmark" }, "Daam"),
		div(
			{ class: statusClass },
			() => icon(stateIcon(model.val.diagnostic?.state ?? null)),
			span(() => stateLabel(model.val.diagnostic)),
		),
		section(
			{ class: "actions" },
			fetchButton,
			div({ class: "secondary-actions" }, reportButton, featureButton),
		),
		div(
			{ class: "contribution-counter", title: contributionLabel },
			() => contributionLabel.val,
		),
		selectorDebugControl,
		footer(
			{ class: "sync-footer", "aria-live": "polite", title: footerMessage },
			() => icon(footerIcon.val, model.val.syncStatus?.stage === "pushing" ? "spin" : ""),
			span(() => footerMessage.val),
		),
	),
);

async function loadSelectorDebugSetting(): Promise<void> {
	if (!import.meta.env.DEV || disposed) {
		return;
	}
	try {
		const stored = await browser.storage.local.get(SELECTOR_DEBUG_KEY);
		if (!disposed) {
			selectorDebugEnabled.val = stored[SELECTOR_DEBUG_KEY] === true;
		}
	} catch {
		if (!disposed) {
			selectorDebugEnabled.val = false;
		}
	}
}

async function loadSyncStatus(): Promise<void> {
	if (disposed) {
		return;
	}
	try {
		const stored = await browser.storage.local.get("daam_sync_status");
		if (!disposed) {
			updateSyncStatus(stored.daam_sync_status as SyncStatus | undefined);
		}
	} catch {
		if (!disposed) {
			model.val = { ...model.val, error: "Unable to read sync status" };
		}
	}
}

async function loadLocalContributions(): Promise<void> {
	if (disposed) {
		return;
	}
	try {
		const stored = await browser.storage.local.get(USER_CONTRIBUTIONS_KEY);
		if (disposed) {
			return;
		}
		const value = stored[USER_CONTRIBUTIONS_KEY];
		if (
			value !== undefined &&
			(typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
		) {
			throw new Error("Stored contribution count is invalid.");
		}
		localContributions.val = value === undefined ? 0 : value;
	} catch {
		if (!disposed) {
			model.val = { ...model.val, error: "Unable to read contribution count" };
		}
	}
}

async function loadGlobalStats(): Promise<void> {
	if (disposed) {
		return;
	}
	try {
		const result: unknown = await browser.runtime.sendMessage({
			type: "FETCH_GLOBAL_STATS",
		});
		if (!disposed) {
			globalStats.val = isStatsResponse(result) ? result : null;
		}
	} catch {
		if (!disposed) {
			globalStats.val = null;
		}
	}
}

function updateSyncStatus(status?: SyncStatus): void {
	if (disposed) {
		return;
	}
	if (status?.stage === "pushed") {
		const remaining = 15_000 - (Date.now() - status.updatedAt);
		if (remaining <= 0) {
			model.val = { ...model.val, syncStatus: undefined };
			return;
		}
		setTimeout(() => {
			if (!disposed && model.val.syncStatus?.updatedAt === status.updatedAt) {
				model.val = { ...model.val, syncStatus: undefined };
			}
		}, remaining);
	}
	model.val = { ...model.val, syncStatus: status };
}

browser.storage.onChanged.addListener((changes, areaName) => {
	if (disposed || areaName !== "local") {
		return;
	}
	if (changes.daam_sync_status) {
		updateSyncStatus(changes.daam_sync_status.newValue as SyncStatus | undefined);
	}
	if (changes[USER_CONTRIBUTIONS_KEY]) {
		const value = changes[USER_CONTRIBUTIONS_KEY].newValue;
		if (value === undefined) {
			localContributions.val = 0;
		} else if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) {
			localContributions.val = value;
		} else {
			model.val = { ...model.val, error: "Contribution count is invalid" };
		}
	}
});

void Promise.all([
	loadSelectorDebugSetting(),
	loadSyncStatus(),
	loadLocalContributions(),
	loadGlobalStats(),
	inspectActiveTab(),
]);
