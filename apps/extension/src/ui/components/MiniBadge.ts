import type { MiniVerdict } from "@daam/contracts";

const STYLE_ID = "daam-mini-badge-styles";
const BADGE_STYLES = `
	.daam-mini-badge {
		position: relative;
		display: inline-flex;
		width: 20px;
		height: 20px;
		box-sizing: border-box;
		align-items: center;
		justify-content: center;
		margin-left: 6px;
		border-radius: 50%;
		vertical-align: middle;
		cursor: help;
	}
	.daam-mini-badge[data-tone="positive"] { background: #dcfce7; color: #15803d; }
	.daam-mini-badge[data-tone="negative"] { background: #fee2e2; color: #b91c1c; }
	.daam-mini-badge[data-tone="neutral"] { background: #f3f4f6; color: #6b7280; }
	.daam-mini-badge svg { width: 12px; height: 12px; }
	.daam-mini-badge:hover::after {
		position: absolute;
		z-index: 2147483647;
		top: calc(100% + 6px);
		left: 50%;
		width: max-content;
		max-width: 220px;
		padding: 5px 7px;
		border-radius: 4px;
		background: #111827;
		color: #fff;
		content: attr(data-daam-tip);
		font: 11px/1.3 sans-serif;
		text-align: center;
		white-space: normal;
		transform: translateX(-50%);
		pointer-events: none;
	}
`;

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

function ensureStyles(): void {
	if (document.getElementById(STYLE_ID) || !document.head) {
		return;
	}
	const style = document.createElement("style");
	style.id = STYLE_ID;
	style.textContent = BADGE_STYLES;
	document.head.append(style);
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

export function insertMiniBadge(
	card: Element,
	priceSelectors: string[],
	verdict: MiniVerdict | undefined,
): void {
	if (!verdict) {
		return;
	}

	const existingBadge = card.querySelector<HTMLElement>(".daam-mini-badge");
	const tone = badgeTone(verdict);
	const icon = iconFor(verdict);
	if (!tone || !icon) {
		existingBadge?.remove();
		return;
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
		existingBadge?.remove();
		return;
	}
	const tooltip = verdict.medianPrice
		? `${verdict.label} · 90d med ${formatMedianPrice(verdict.medianPrice)}`
		: verdict.label;
	if (existingBadge) {
		existingBadge.dataset.tone = tone;
		existingBadge.dataset.daamTip = tooltip;
		existingBadge.setAttribute("aria-label", verdict.label);
		existingBadge.replaceChildren(makeIcon(icon));
		return;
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

	const badge = document.createElement("span");
	badge.className = "daam-mini-badge";
	badge.dataset.tone = tone;
	badge.dataset.daamTip = tooltip;
	badge.setAttribute("aria-label", verdict.label);
	badge.append(makeIcon(icon));
	ensureStyles();
	priceContainer.insertAdjacentElement("afterend", badge);
}
