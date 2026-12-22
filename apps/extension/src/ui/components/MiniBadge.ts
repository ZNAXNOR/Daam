import type { MiniVerdict } from "@daam/contracts";

const BADGE_HOST_CLASS = "daam-mini-badge-host";
const BADGE_STYLES = `
	:host {
		display: inline-flex;
		vertical-align: middle;
		margin-left: 6px;
		contain: layout style paint;
	}
	.daam-mini-badge {
		position: relative;
		display: inline-flex;
		width: 20px;
		height: 20px;
		box-sizing: border-box;
		align-items: center;
		justify-content: center;
		border-radius: 50%;
		vertical-align: middle;
		cursor: help;
		contain: layout style paint;
	}
	.daam-mini-badge[data-tone="positive"] { background: #dcfce7; color: #15803d; }
	.daam-mini-badge[data-tone="negative"] { background: #fee2e2; color: #b91c1c; }
	.daam-mini-badge[data-tone="neutral"] { background: #f3f4f6; color: #6b7280; }
	.daam-mini-badge svg { width: 12px; height: 12px; }
`;

let sharedBadgeSheet: CSSStyleSheet | null | undefined;

function getSharedBadgeSheet(): CSSStyleSheet | null {
	if (sharedBadgeSheet !== undefined) {
		return sharedBadgeSheet;
	}
	if (
		typeof CSSStyleSheet !== "undefined" &&
		typeof CSSStyleSheet.prototype.replaceSync === "function"
	) {
		try {
			const sheet = new CSSStyleSheet();
			sheet.replaceSync(BADGE_STYLES);
			sharedBadgeSheet = sheet;
			return sheet;
		} catch {
			sharedBadgeSheet = null;
			return null;
		}
	}
	sharedBadgeSheet = null;
	return null;
}

function attachBadgeStyles(shadow: ShadowRoot): void {
	const sheet = getSharedBadgeSheet();
	if (sheet && "adoptedStyleSheets" in shadow) {
		shadow.adoptedStyleSheets = [sheet];
		return;
	}
	const style = document.createElement("style");
	style.textContent = BADGE_STYLES;
	shadow.append(style);
}

function badgeTone(verdict: MiniVerdict): "positive" | "negative" | "neutral" | null {
	switch (verdict.code) {
		case "true_deal":
		case "lowest_seen":
			return "positive";
		case "inflated":
		case "highest_seen":
			return "negative";
		case "fair_price":
		case "steady":
			return "neutral";
		default:
			return null;
	}
}

function iconFor(verdict: MiniVerdict): "down" | "up" | "minus" | null {
	switch (verdict.code) {
		case "true_deal":
		case "lowest_seen":
			return "down";
		case "inflated":
		case "highest_seen":
			return "up";
		case "fair_price":
		case "steady":
			return "minus";
		default:
			return null;
	}
}

function makeIcon(kind: "down" | "up" | "minus"): SVGSVGElement {
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("fill", "none");
	svg.setAttribute("stroke", "currentColor");
	svg.setAttribute("stroke-width", "2.25");
	svg.setAttribute("stroke-linecap", "round");
	svg.setAttribute("stroke-linejoin", "round");
	svg.setAttribute("aria-hidden", "true");

	const pathData =
		kind === "down"
			? ["m22 17-8.5-8.5-5 5L2 7", "M16 17h6v-6"]
			: kind === "up"
				? ["m22 7-8.5 8.5-5-5L2 17", "M16 7h6v6"]
				: ["M5 12h14"];
	for (const data of pathData) {
		const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
		path.setAttribute("d", data);
		svg.append(path);
	}
	return svg;
}

function formatMedianPrice(price: number): string {
	try {
		return new Intl.NumberFormat("en-IN", {
			style: "currency",
			currency: "INR",
			maximumFractionDigits: 0,
		}).format(price);
	} catch {
		return `₹${Math.round(price).toLocaleString("en-IN")}`;
	}
}

type PreparedMiniBadge =
	| { action: "remove"; existingHost: HTMLElement }
	| {
			action: "mount";
			existingHost: HTMLElement | null;
			priceContainer: HTMLElement;
			verdict: MiniVerdict;
			tone: "positive" | "negative" | "neutral";
			icon: "down" | "up" | "minus";
			tooltip: string;
	  };

function prepareMiniBadgeTarget(
	card: Element,
	priceSelectors: string[],
	verdict: MiniVerdict | undefined,
): PreparedMiniBadge | null {
	if (!verdict) {
		return null;
	}

	const existingHost = card.querySelector<HTMLElement>(`.${BADGE_HOST_CLASS}`);
	const tone = badgeTone(verdict);
	const icon = iconFor(verdict);
	if (!tone || !icon) {
		return existingHost ? { action: "remove", existingHost } : null;
	}

	const visiblePrices = Array.from(card.querySelectorAll<HTMLElement>(".a-price")).filter(
		(price) => {
			const style = window.getComputedStyle(price);
			return (
				price.getClientRects().length > 0 &&
				style.display !== "none" &&
				style.visibility !== "hidden"
			);
		},
	);
	const firstVisiblePrice = visiblePrices[0];
	if (!firstVisiblePrice) {
		return existingHost ? { action: "remove", existingHost } : null;
	}

	let priceContainer = firstVisiblePrice;
	for (const selector of priceSelectors) {
		try {
			const priceElement = card.querySelector(selector);
			const candidate = priceElement?.closest<HTMLElement>(".a-price");
			if (candidate && visiblePrices.includes(candidate)) {
				priceContainer = candidate;
				break;
			}
		} catch {
			continue;
		}
	}

	const tooltip = verdict.medianPrice
		? `${verdict.label} · 90d med ${formatMedianPrice(verdict.medianPrice)}`
		: verdict.label;

	return {
		action: "mount",
		existingHost,
		priceContainer,
		verdict,
		tone,
		icon,
		tooltip,
	};
}

function commitMiniBadge(prepared: PreparedMiniBadge): void {
	if (prepared.action === "remove") {
		prepared.existingHost.remove();
		return;
	}

	const { existingHost, priceContainer, verdict, tone, icon, tooltip } = prepared;
	if (existingHost?.shadowRoot) {
		const existingBadge = existingHost.shadowRoot.querySelector<HTMLElement>(".daam-mini-badge");
		if (existingBadge) {
			existingBadge.dataset.tone = tone;
			existingBadge.dataset.daamTip = tooltip;
			existingBadge.title = tooltip;
			existingBadge.setAttribute("aria-label", verdict.label);
			existingBadge.replaceChildren(makeIcon(icon));
			return;
		}
	}

	const host = existingHost ?? document.createElement("span");
	host.className = BADGE_HOST_CLASS;
	host.dataset.daamUi = "true";
	host.style.cssText =
		"display:inline-flex;vertical-align:middle;margin-left:6px;contain:layout style paint;";
	const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
	shadow.replaceChildren();
	attachBadgeStyles(shadow);

	const badge = document.createElement("span");
	badge.className = "daam-mini-badge";
	badge.dataset.tone = tone;
	badge.dataset.daamTip = tooltip;
	badge.title = tooltip;
	badge.setAttribute("aria-label", verdict.label);
	badge.append(makeIcon(icon));
	shadow.append(badge);

	if (!existingHost) {
		priceContainer.insertAdjacentElement("afterend", host);
	}
}

/**
 * Batches all DOM reads (`getComputedStyle`, `getClientRects`) before any DOM
 * writes so mounting up to 3 badges per frame causes zero layout thrashing.
 */
export function insertMiniBadges(
	entries: ReadonlyArray<{
		card: Element;
		priceSelectors: string[];
		verdict: MiniVerdict | undefined;
	}>,
): void {
	const prepared = entries.map((entry) =>
		prepareMiniBadgeTarget(entry.card, entry.priceSelectors, entry.verdict),
	);
	for (const item of prepared) {
		if (item) {
			commitMiniBadge(item);
		}
	}
}

export function insertMiniBadge(
	card: Element,
	priceSelectors: string[],
	verdict: MiniVerdict | undefined,
): void {
	const prepared = prepareMiniBadgeTarget(card, priceSelectors, verdict);
	if (prepared) {
		commitMiniBadge(prepared);
	}
}
