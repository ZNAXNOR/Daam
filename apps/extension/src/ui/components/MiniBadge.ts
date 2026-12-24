import type { MiniVerdict } from "@daam/contracts";

const BADGE_STYLE_ELEMENT_ID = "daam-mini-badge-styles";
const BADGE_CLASS = "daam-mb-badge";
const BADGE_SELECTOR = '[data-daam-badge="1"]';
const BADGE_STYLES = `
	.${BADGE_CLASS} {
		all: initial;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 20px;
		height: 20px;
		margin-left: 6px;
		box-sizing: border-box;
		border-radius: 9999px;
		vertical-align: middle;
		cursor: help;
		font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
		font-size: 11px;
		font-weight: 700;
		line-height: 1;
		user-select: none;
	}
	.${BADGE_CLASS}[data-tone="positive"] {
		background-color: #dcfce7;
		color: #15803d;
	}
	.${BADGE_CLASS}[data-tone="negative"] {
		background-color: #fee2e2;
		color: #b91c1c;
	}
	.${BADGE_CLASS}[data-tone="neutral"] {
		background-color: #f3f4f6;
		color: #6b7280;
	}
`;

function ensureSharedBadgeStyles(): void {
	if (document.getElementById(BADGE_STYLE_ELEMENT_ID)) {
		return;
	}
	const style = document.createElement("style");
	style.id = BADGE_STYLE_ELEMENT_ID;
	style.textContent = BADGE_STYLES;
	(document.head ?? document.documentElement)?.append(style);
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

function symbolFor(kind: "down" | "up" | "minus"): string {
	switch (kind) {
		case "down":
			return "↓";
		case "up":
			return "↑";
		case "minus":
			return "–";
	}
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
	| { action: "remove"; existingBadge: HTMLElement }
	| {
			action: "mount";
			existingBadge: HTMLElement | null;
			priceContainer: HTMLElement;
			tone: "positive" | "negative" | "neutral";
			symbol: string;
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

	const existingBadge = card.querySelector<HTMLElement>(BADGE_SELECTOR);
	const tone = badgeTone(verdict);
	const icon = iconFor(verdict);
	if (!tone || !icon) {
		return existingBadge ? { action: "remove", existingBadge } : null;
	}

	const isVisibleElement = (el: HTMLElement): boolean => {
		if (el.getClientRects().length === 0) {
			return false;
		}
		const style = window.getComputedStyle(el);
		return style.display !== "none" && style.visibility !== "hidden";
	};

	const visiblePrices = Array.from(card.querySelectorAll<HTMLElement>(".a-price")).filter(
		isVisibleElement,
	);
	let priceContainer = visiblePrices[0] ?? null;

	if (priceContainer) {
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
	} else {
		for (const selector of priceSelectors) {
			try {
				const candidates = Array.from(card.querySelectorAll<HTMLElement>(selector));
				const visibleCandidate = candidates.find(isVisibleElement);
				if (visibleCandidate) {
					priceContainer = visibleCandidate;
					break;
				}
			} catch {
				continue;
			}
		}
	}

	if (!priceContainer) {
		return existingBadge ? { action: "remove", existingBadge } : null;
	}

	const tooltip = verdict.medianPrice
		? `${verdict.label} · 90d med ${formatMedianPrice(verdict.medianPrice)}`
		: verdict.label;

	return {
		action: "mount",
		existingBadge,
		priceContainer,
		tone,
		symbol: symbolFor(icon),
		tooltip,
	};
}

function commitMiniBadge(prepared: PreparedMiniBadge): void {
	if (prepared.action === "remove") {
		prepared.existingBadge.remove();
		return;
	}

	ensureSharedBadgeStyles();

	const { existingBadge, priceContainer, tone, symbol, tooltip } = prepared;
	if (existingBadge) {
		if (existingBadge.previousElementSibling !== priceContainer) {
			priceContainer.insertAdjacentElement("afterend", existingBadge);
		}
		if (
			existingBadge.dataset.tone === tone &&
			existingBadge.dataset.daamTip === tooltip &&
			existingBadge.textContent === symbol
		) {
			return;
		}
		existingBadge.dataset.tone = tone;
		existingBadge.dataset.daamTip = tooltip;
		existingBadge.title = tooltip;
		existingBadge.textContent = symbol;
		return;
	}

	const badge = document.createElement("span");
	badge.className = BADGE_CLASS;
	badge.dataset.daamBadge = "1";
	badge.dataset.daamUi = "true";
	badge.dataset.tone = tone;
	badge.dataset.daamTip = tooltip;
	badge.title = tooltip;
	badge.setAttribute("aria-hidden", "true");
	badge.textContent = symbol;
	priceContainer.insertAdjacentElement("afterend", badge);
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
