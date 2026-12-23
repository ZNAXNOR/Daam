import type { ProductPayload } from "@daam/contracts";
import {
	formatFreshness,
	formatINR,
	formatShortDate,
	type LocalPriceSnapshotPoint,
	type LocalProductDetailResponse,
	type LocalProductRow,
	type TimeframeKey,
} from "../../api/localApi";
import {
	buildStoreFallbackSearchUrl,
	createDaamMonogramSvg,
	type DaamTheme,
} from "../../config/stores";
import { el } from "../primitives/dom";
import { DAAM_TOKENS } from "../primitives/tokens";

export type InlineWidgetState = {
	productId: string | null;
	title?: string;
	livePrice?: number;
	detail: LocalProductDetailResponse | null;
	currentMarketplace?: string;
	extractionNote?: string;
};

type PillVisualState = "cheaper" | "lowest" | "silent";

interface ChartCoord {
	date: string;
	price: number;
	x: number;
	y: number;
}

const CHART_W = 274;
const CHART_H = 108;
const RANGES: readonly TimeframeKey[] = ["1M", "3M", "6M", "1Y"];

const WIDGET_STYLES = `
	${DAAM_TOKENS}

	:host {
		display: block;
		position: relative;
		min-height: 32px;
		width: fit-content;
		max-width: 100%;
		margin: 10px 0 8px;
		z-index: 1000;
		font-family: var(--daam-font-ui);
		color: var(--daam-ink-primary);
		line-height: 1.4;
	}

	.daam-scope {
		position: relative;
		min-height: 32px;
		font-family: var(--daam-font-ui);
		color: var(--daam-ink-primary);
	}

	.daam-pill {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		height: 32px;
		padding: 0 11px 0 8px;
		border-radius: var(--daam-radius-pill);
		border: 1px solid var(--daam-border-hairline);
		background: var(--daam-glass-surface);
		color: var(--daam-ink-primary);
		font-family: var(--daam-font-ui);
		font-size: 12px;
		font-weight: 500;
		line-height: 1;
		cursor: pointer;
		box-shadow: var(--daam-shadow-glass), var(--daam-specular-top);
		-webkit-backdrop-filter: var(--daam-blur-surface);
		backdrop-filter: var(--daam-blur-surface);
		transition: transform 170ms var(--daam-ease-spring),
			border-color 160ms ease, box-shadow 170ms ease,
			background-color 180ms ease, color 180ms ease;
	}

	.daam-pill:hover {
		border-color: var(--daam-border-strong);
		box-shadow: var(--daam-shadow-glass-hover), var(--daam-specular-top);
		transform: translateY(-1px);
	}

	.daam-pill:active {
		transform: scale(0.98);
	}

	.daam-pill:focus-visible,
	.daam-range-btn:focus-visible,
	.daam-store-row:focus-visible,
	.daam-visit-btn:focus-visible,
	.daam-report-link:focus-visible {
		outline: none;
		box-shadow: 0 0 0 3px var(--daam-focus-ring);
	}

	.daam-pill-mark {
		width: 19px;
		height: 19px;
		border-radius: var(--daam-radius-pill);
		background: var(--daam-btn-primary-bg);
		color: var(--daam-btn-primary-fg);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	.daam-pill-mark svg {
		width: 13px;
		height: 13px;
		display: block;
	}

	.daam-pill-text {
		white-space: nowrap;
		letter-spacing: -0.005em;
	}

	.daam-pill[data-state="silent"] .daam-pill-text {
		color: var(--daam-ink-secondary);
	}

	.daam-pill-chevron {
		width: 13px;
		height: 13px;
		color: var(--daam-ink-muted);
		transition: transform 220ms var(--daam-ease-popover);
		flex-shrink: 0;
	}

	.daam-pill[aria-expanded="true"] .daam-pill-chevron {
		transform: rotate(180deg);
	}

	.daam-popover {
		position: absolute;
		top: calc(100% + 8px);
		left: 0;
		width: 560px;
		max-width: calc(100vw - 32px);
		padding: 16px;
		border-radius: var(--daam-radius-popover);
		background: var(--daam-popover-surface);
		border: 1px solid var(--daam-border-strong);
		box-shadow: var(--daam-shadow-modal), var(--daam-specular-top);
		-webkit-backdrop-filter: var(--daam-blur-strong);
		backdrop-filter: var(--daam-blur-strong);
		color: var(--daam-ink-primary);
		display: flex;
		flex-direction: column;
		gap: 12px;
		transform-origin: top left;
		opacity: 0;
		transform: translateY(-6px) scale(0.97);
		pointer-events: none;
		visibility: hidden;
		transition: opacity 180ms ease,
			transform 240ms var(--daam-ease-popover),
			width 200ms var(--daam-ease-popover),
			visibility 0ms linear 200ms,
			background-color 200ms ease,
			border-color 200ms ease;
	}

	.daam-popover[data-state="silent"] {
		width: 340px;
	}

	.daam-popover.is-open {
		opacity: 1;
		transform: translateY(0) scale(1);
		pointer-events: auto;
		visibility: visible;
		transition: opacity 180ms ease,
			transform 240ms var(--daam-ease-popover),
			width 200ms var(--daam-ease-popover),
			visibility 0ms linear 0ms,
			background-color 200ms ease,
			border-color 200ms ease;
	}

	.daam-tracked-grid {
		display: grid;
		grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
		gap: 16px;
		align-items: stretch;
	}

	@media (max-width: 560px) {
		.daam-tracked-grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	.daam-col-left {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}

	.daam-col-right {
		display: flex;
		flex-direction: column;
		gap: 8px;
		min-width: 0;
	}

	.daam-top-stats {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 8px;
		padding-bottom: 10px;
		border-bottom: 1px solid var(--daam-border-hairline);
	}

	.daam-stat-pair {
		display: flex;
		align-items: baseline;
		gap: 16px;
	}

	.daam-stat {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.daam-stat-label {
		font-size: 10.5px;
		font-weight: 500;
		color: var(--daam-ink-muted);
		letter-spacing: 0.01em;
	}

	.daam-stat-value {
		font-size: 14.5px;
		font-weight: 600;
		color: var(--daam-ink-primary);
		font-variant-numeric: tabular-nums;
		letter-spacing: -0.015em;
		line-height: 1.1;
	}

	.daam-freshness {
		font-size: 10.5px;
		font-weight: 500;
		color: var(--daam-ink-muted);
		white-space: nowrap;
		padding: 4px 8px;
		border-radius: var(--daam-radius-pill);
		background: var(--daam-glass-subtle);
		border: 1px solid var(--daam-border-hairline);
		line-height: 1;
	}

	.daam-chart-block {
		display: flex;
		flex-direction: column;
		gap: 8px;
		flex: 1;
	}

	.daam-chart-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 8px;
	}

	.daam-chart-titles {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.daam-section-title {
		font-size: 11.5px;
		font-weight: 600;
		color: var(--daam-ink-primary);
		letter-spacing: -0.005em;
		line-height: 1.2;
	}

	.daam-store-subtitle {
		font-size: 10.5px;
		font-weight: 500;
		color: var(--daam-ink-muted);
		line-height: 1.2;
		white-space: nowrap;
	}

	.daam-range-tabs {
		display: inline-flex;
		gap: 2px;
		padding: 2px;
		border-radius: var(--daam-radius-pill);
		background: var(--daam-glass-subtle);
		border: 1px solid var(--daam-border-hairline);
		flex-shrink: 0;
	}

	.daam-range-btn {
		border: 0;
		background: transparent;
		color: var(--daam-ink-muted);
		font-family: var(--daam-font-ui);
		font-size: 10.5px;
		font-weight: 500;
		padding: 3px 7px;
		border-radius: var(--daam-radius-pill);
		cursor: pointer;
		line-height: 1;
		transition: background-color 150ms ease, color 150ms ease,
			box-shadow 150ms ease;
	}

	.daam-range-btn:hover {
		color: var(--daam-ink-primary);
	}

	.daam-range-btn[aria-pressed="true"] {
		background: var(--daam-glass-active);
		color: var(--daam-ink-primary);
		font-weight: 600;
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.1);
	}

	.daam-chart-wrap {
		position: relative;
		flex: 1;
		min-height: 118px;
		padding: 6px 4px 2px;
		border-radius: 14px;
		background: var(--daam-glass-subtle);
		border: 1px solid var(--daam-border-hairline);
		box-shadow: var(--daam-specular-top);
		cursor: crosshair;
		touch-action: none;
	}

	.daam-sparkline {
		width: 100%;
		height: 108px;
		display: block;
		overflow: visible;
	}

	.daam-hover-dot {
		position: absolute;
		width: 9px;
		height: 9px;
		border-radius: 9999px;
		background: var(--daam-chart-stroke);
		border: 2px solid var(--daam-popover-surface);
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
		transform: translate(-50%, -50%);
		pointer-events: none;
		opacity: 0;
		transition: opacity 100ms ease;
	}

	.daam-hover-dot.is-visible {
		opacity: 1;
	}

	.daam-tooltip {
		position: absolute;
		top: 8px;
		left: 0;
		transform: translateX(-50%);
		padding: 4px 8px;
		border-radius: var(--daam-radius-pill);
		background: var(--daam-btn-primary-bg);
		color: var(--daam-btn-primary-fg);
		font-size: 10.5px;
		font-weight: 600;
		white-space: nowrap;
		pointer-events: none;
		opacity: 0;
		box-shadow: 0 6px 18px -6px rgba(0, 0, 0, 0.35);
		transition: opacity 120ms ease;
		font-variant-numeric: tabular-nums;
		z-index: 2;
	}

	.daam-tooltip.is-visible {
		opacity: 1;
	}

	.daam-stores-header {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding-bottom: 10px;
		border-bottom: 1px solid var(--daam-border-hairline);
	}

	.daam-stores-hint {
		font-size: 10.5px;
		font-weight: 500;
		color: var(--daam-ink-muted);
		line-height: 1.2;
	}

	.daam-store-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 7px;
	}

	.daam-store-row {
		display: flex;
		flex-direction: column;
		gap: 5px;
		padding: 9px 10px 9px 12px;
		border-radius: 14px;
		background: var(--daam-glass-subtle);
		border: 1px solid var(--daam-border-hairline);
		box-shadow: var(--daam-specular-top);
		cursor: pointer;
		user-select: none;
		transition: border-color 160ms ease, background-color 160ms ease,
			box-shadow 160ms ease, transform 150ms var(--daam-ease-spring);
	}

	.daam-store-row:hover {
		border-color: var(--daam-border-strong);
		transform: translateY(-1px);
	}

	.daam-store-row.active-glass-box {
		background: var(--daam-glass-active);
		border-color: var(--daam-active-box-border);
		box-shadow: var(--daam-shadow-glass), var(--daam-specular-top);
	}

	.daam-store-top {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}

	.daam-store-name {
		font-size: 12.5px;
		font-weight: 600;
		color: var(--daam-ink-primary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.daam-store-price {
		font-size: 12.5px;
		font-weight: 600;
		color: var(--daam-ink-primary);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.daam-store-bottom {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.daam-store-eta {
		font-size: 11px;
		color: var(--daam-ink-muted);
		white-space: nowrap;
	}

	.daam-visit-btn {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		height: 24px;
		padding: 0 9px;
		border-radius: var(--daam-radius-pill);
		background: var(--daam-btn-secondary-bg);
		color: var(--daam-btn-secondary-fg);
		border: 1px solid var(--daam-border-hairline);
		font-size: 10.5px;
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
		transition: opacity 150ms ease, transform 150ms var(--daam-ease-spring),
			border-color 150ms ease;
	}

	.daam-store-row.active-glass-box .daam-visit-btn {
		background: var(--daam-btn-primary-bg);
		color: var(--daam-btn-primary-fg);
		border-color: var(--daam-btn-primary-bg);
	}

	.daam-visit-btn:hover {
		opacity: 0.88;
		transform: translateY(-1px);
	}

	.daam-silent-body {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 12px;
		border-radius: 14px;
		background: var(--daam-glass-subtle);
		border: 1px solid var(--daam-border-hairline);
		box-shadow: var(--daam-specular-top);
	}

	.daam-silent-heading {
		display: flex;
		align-items: center;
		gap: 7px;
		font-size: 12.5px;
		font-weight: 600;
		color: var(--daam-ink-primary);
	}

	.daam-silent-copy {
		margin: 0;
		font-size: 11.5px;
		line-height: 1.45;
		color: var(--daam-ink-secondary);
	}

	.daam-silent-dot {
		width: 6px;
		height: 6px;
		border-radius: 9999px;
		background: var(--daam-ink-muted);
		flex-shrink: 0;
	}

	.daam-popover-footer {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 10px;
		padding-top: 9px;
		border-top: 1px solid var(--daam-border-hairline);
	}

	.daam-report-link {
		background: transparent;
		border: 0;
		font-family: var(--daam-font-ui);
		font-size: 11px;
		font-weight: 500;
		line-height: inherit;
		color: var(--daam-ink-muted);
		text-decoration: none;
		border-radius: 6px;
		padding: 2px 3px;
		margin: -2px -3px;
		cursor: pointer;
		transition: color 140ms ease;
	}

	.daam-report-link:hover {
		color: var(--daam-ink-primary);
	}

	.daam-dev-meta {
		margin-right: auto;
		font-size: 10px;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		color: var(--daam-ink-muted);
		max-width: 240px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.is-hidden {
		display: none !important;
	}

	@media (prefers-reduced-motion: reduce) {
		*,
		*::before,
		*::after {
			transition-duration: 0.01ms !important;
			animation-duration: 0.01ms !important;
		}
	}
`;

function createChevronSvg(): SVGSVGElement {
	const ns = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(ns, "svg");
	svg.setAttribute("class", "daam-pill-chevron");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("fill", "none");
	svg.setAttribute("stroke", "currentColor");
	svg.setAttribute("stroke-width", "2.1");
	svg.setAttribute("stroke-linecap", "round");
	svg.setAttribute("stroke-linejoin", "round");
	svg.setAttribute("aria-hidden", "true");
	const path = document.createElementNS(ns, "path");
	path.setAttribute("d", "m6 9 6 6 6-6");
	svg.append(path);
	return svg;
}

function createSparklineSvg(): {
	svg: SVGSVGElement;
	areaPath: SVGPathElement;
	linePath: SVGPathElement;
	hoverGuide: SVGLineElement;
} {
	const ns = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(ns, "svg");
	svg.setAttribute("class", "daam-sparkline");
	svg.setAttribute("viewBox", `0 0 ${CHART_W} ${CHART_H}`);
	svg.setAttribute("preserveAspectRatio", "none");
	svg.setAttribute("aria-label", "Interactive price history chart");

	const defs = document.createElementNS(ns, "defs");
	const grad = document.createElementNS(ns, "linearGradient");
	grad.setAttribute("id", "daamAreaGrad");
	grad.setAttribute("x1", "0");
	grad.setAttribute("y1", "0");
	grad.setAttribute("x2", "0");
	grad.setAttribute("y2", "1");

	const stopTop = document.createElementNS(ns, "stop");
	stopTop.setAttribute("offset", "0%");
	stopTop.setAttribute("stop-color", "var(--daam-chart-fill-top)");
	const stopBottom = document.createElementNS(ns, "stop");
	stopBottom.setAttribute("offset", "100%");
	stopBottom.setAttribute("stop-color", "var(--daam-chart-fill-bottom)");
	grad.append(stopTop, stopBottom);
	defs.append(grad);

	const gridTop = document.createElementNS(ns, "line");
	gridTop.setAttribute("x1", "0");
	gridTop.setAttribute("y1", "18");
	gridTop.setAttribute("x2", String(CHART_W));
	gridTop.setAttribute("y2", "18");
	gridTop.setAttribute("stroke", "var(--daam-chart-grid)");
	gridTop.setAttribute("stroke-width", "1");
	gridTop.setAttribute("stroke-dasharray", "3 4");

	const gridBottom = document.createElementNS(ns, "line");
	gridBottom.setAttribute("x1", "0");
	gridBottom.setAttribute("y1", "92");
	gridBottom.setAttribute("x2", String(CHART_W));
	gridBottom.setAttribute("y2", "92");
	gridBottom.setAttribute("stroke", "var(--daam-chart-grid)");
	gridBottom.setAttribute("stroke-width", "1");
	gridBottom.setAttribute("stroke-dasharray", "3 4");

	const areaPath = document.createElementNS(ns, "path");
	areaPath.setAttribute("fill", "url(#daamAreaGrad)");

	const linePath = document.createElementNS(ns, "path");
	linePath.setAttribute("fill", "none");
	linePath.setAttribute("stroke", "var(--daam-chart-stroke)");
	linePath.setAttribute("stroke-width", "1.9");
	linePath.setAttribute("stroke-linecap", "round");
	linePath.setAttribute("stroke-linejoin", "round");
	linePath.setAttribute("vector-effect", "non-scaling-stroke");

	const hoverGuide = document.createElementNS(ns, "line");
	hoverGuide.setAttribute("x1", "0");
	hoverGuide.setAttribute("y1", "8");
	hoverGuide.setAttribute("x2", "0");
	hoverGuide.setAttribute("y2", "100");
	hoverGuide.setAttribute("stroke", "var(--daam-border-strong)");
	hoverGuide.setAttribute("stroke-width", "1");
	hoverGuide.setAttribute("stroke-dasharray", "2 3");
	hoverGuide.setAttribute("vector-effect", "non-scaling-stroke");
	hoverGuide.setAttribute("opacity", "0");

	svg.append(defs, gridTop, gridBottom, areaPath, linePath, hoverGuide);
	return { svg, areaPath, linePath, hoverGuide };
}

function getSeriesForStore(
	detail: LocalProductDetailResponse,
	store: LocalProductRow,
	range: TimeframeKey,
): LocalPriceSnapshotPoint[] {
	const bucket = detail.priceHistory.timeframes[range];
	const fromRange = bucket?.[store.marketplace];
	if (fromRange && fromRange.length > 0) {
		return fromRange;
	}
	const fallback = detail.priceHistory.byMarketplace[store.marketplace];
	if (fallback && fallback.length > 0) {
		return fallback;
	}
	return [{ id: 0, price: store.current_price, captured_at: store.updated_at }];
}

function computePillSummary(state: InlineWidgetState): {
	visualState: PillVisualState;
	pillText: string;
	defaultStore: LocalProductRow | null;
	sortedStores: LocalProductRow[];
} {
	const detail = state.detail;
	if (!detail || detail.comparisons.length === 0) {
		return {
			visualState: "silent",
			pillText: "Tracking price",
			defaultStore: null,
			sortedStores: [],
		};
	}

	const sortedStores = [...detail.comparisons].sort((a, b) => {
		if (a.in_stock !== b.in_stock) {
			return Number(b.in_stock) - Number(a.in_stock);
		}
		return a.current_price - b.current_price;
	});

	const hasMeaningfulHistory = detail.stats.snapshotCount >= 2 || sortedStores.length >= 2;
	if (!hasMeaningfulHistory) {
		return {
			visualState: "silent",
			pillText: "Tracking price",
			defaultStore: null,
			sortedStores,
		};
	}

	const currentMarket = (state.currentMarketplace ?? "Amazon").toLowerCase();
	const currentOffer =
		sortedStores.find(
			(s) =>
				state.productId !== null &&
				s.asin_or_sku.toLowerCase() === state.productId.toLowerCase(),
		) ??
		sortedStores.find((s) => s.marketplace.toLowerCase() === currentMarket) ??
		detail.product;

	const currentPrice =
		typeof state.livePrice === "number" && state.livePrice > 0
			? state.livePrice
			: currentOffer.current_price;

	const inStock = sortedStores.filter((s) => s.in_stock);
	const pool = inStock.length > 0 ? inStock : sortedStores;
	const cheapest = pool[0] ?? currentOffer;

	if (
		cheapest.marketplace.toLowerCase() !== currentOffer.marketplace.toLowerCase() &&
		cheapest.current_price < currentPrice
	) {
		const savings = Math.round(currentPrice - cheapest.current_price);
		return {
			visualState: "cheaper",
			pillText: `${formatINR(cheapest.current_price)} on ${cheapest.marketplace} · Save ${formatINR(savings)}`,
			defaultStore: cheapest,
			sortedStores,
		};
	}

	const thirtyDaySeries = getSeriesForStore(detail, currentOffer, "1M");
	const thirtyDayMin = Math.min(
		...thirtyDaySeries.map((pt) => pt.price),
		currentOffer.current_price,
	);
	if (currentPrice <= thirtyDayMin || currentPrice <= detail.stats.lowestPrice) {
		return {
			visualState: "lowest",
			pillText: "Lowest in 30d",
			defaultStore: currentOffer,
			sortedStores,
		};
	}

	return {
		visualState: "lowest",
		pillText:
			sortedStores.length > 1
				? `${formatINR(currentPrice)} · ${sortedStores.length} stores compared`
				: `${formatINR(currentPrice)} · Tracking history`,
		defaultStore: currentOffer,
		sortedStores,
	};
}

function computeChartCoords(series: LocalPriceSnapshotPoint[]): {
	minPrice: number;
	maxPrice: number;
	coords: ChartCoord[];
} {
	const top = 18;
	const bottom = 92;
	const prices = series.map((pt) => pt.price);
	const minPrice = Math.min(...prices);
	const maxPrice = Math.max(...prices);
	const span = maxPrice - minPrice;

	const coords = series.map((pt, idx) => ({
		date: formatShortDate(pt.captured_at),
		price: pt.price,
		x: series.length === 1 ? CHART_W / 2 : (idx / (series.length - 1)) * CHART_W,
		y: span <= 0 ? (top + bottom) / 2 : bottom - ((pt.price - minPrice) / span) * (bottom - top),
	}));

	return { minPrice, maxPrice, coords };
}

export class InlinePriceWidget {
	private readonly host: HTMLElement;
	private readonly scopeEl: HTMLDivElement;
	private readonly pill: HTMLButtonElement;
	private readonly pillText: HTMLSpanElement;
	private readonly popover: HTMLElement;
	private readonly trackedView: HTMLDivElement;
	private readonly silentView: HTMLDivElement;
	private readonly silentCopy: HTMLParagraphElement;
	private readonly statLow: HTMLSpanElement;
	private readonly statHigh: HTMLSpanElement;
	private readonly freshness: HTMLSpanElement;
	private readonly chartStoreLabel: HTMLSpanElement;
	private readonly rangeBtns: HTMLButtonElement[];
	private readonly chartWrap: HTMLDivElement;
	private readonly sparkline: SVGSVGElement;
	private readonly areaPath: SVGPathElement;
	private readonly linePath: SVGPathElement;
	private readonly hoverGuide: SVGLineElement;
	private readonly hoverDot: HTMLDivElement;
	private readonly tooltip: HTMLDivElement;
	private readonly storeList: HTMLUListElement;
	private readonly devMeta: HTMLSpanElement | null;

	private currentState: InlineWidgetState;
	private lastRenderedProductId: string | null = null;
	private sortedStores: LocalProductRow[] = [];
	private selectedMarketplace: string | null = null;
	private range: TimeframeKey = "1M";
	private popoverOpen = false;
	private points: ChartCoord[] = [];
	private visualState: PillVisualState = "silent";

	constructor(
		private readonly shadowRoot: ShadowRoot,
		initialState: InlineWidgetState,
		initialTheme: DaamTheme = "light",
	) {
		this.host = shadowRoot.host as HTMLElement;
		this.currentState = initialState;

		const style = el("style", { textContent: WIDGET_STYLES });
		this.scopeEl = el("div", { className: "daam-scope" });

		const mark = el("span", { className: "daam-pill-mark", "aria-hidden": "true" });
		mark.append(createDaamMonogramSvg());
		this.pillText = el("span", { className: "daam-pill-text", textContent: "Tracking price" });
		this.pill = el(
			"button",
			{
				type: "button",
				className: "daam-pill",
				id: "daam-pill",
				"data-state": "silent",
				"aria-expanded": "false",
				"aria-controls": "daam-popover",
			},
			mark,
			this.pillText,
			createChevronSvg(),
		);

		this.statLow = el("span", { className: "daam-stat-value", textContent: "—" });
		this.statHigh = el("span", { className: "daam-stat-value", textContent: "—" });
		this.freshness = el("span", { className: "daam-freshness", textContent: "Updated recently" });

		const topStats = el(
			"div",
			{ className: "daam-top-stats" },
			el(
				"div",
				{ className: "daam-stat-pair" },
				el(
					"div",
					{ className: "daam-stat" },
					el("span", { className: "daam-stat-label", textContent: "Lowest" }),
					this.statLow,
				),
				el(
					"div",
					{ className: "daam-stat" },
					el("span", { className: "daam-stat-label", textContent: "Highest" }),
					this.statHigh,
				),
			),
			this.freshness,
		);

		this.chartStoreLabel = el("span", {
			className: "daam-store-subtitle",
			id: "daam-chart-store-label",
			textContent: "Price trend",
		});

		const rangeTabs = el("div", {
			className: "daam-range-tabs",
			role: "group",
			"aria-label": "History timeframe",
		});
		this.rangeBtns = RANGES.map((rangeKey) => {
			const btn = el("button", {
				type: "button",
				className: "daam-range-btn",
				"data-range": rangeKey,
				"aria-pressed": String(rangeKey === this.range),
				textContent: rangeKey,
			});
			btn.addEventListener("click", () => {
				this.range = rangeKey;
				for (const other of this.rangeBtns) {
					other.setAttribute("aria-pressed", String(other === btn));
				}
				this.renderSparkline();
			});
			rangeTabs.append(btn);
			return btn;
		});

		const spark = createSparklineSvg();
		this.sparkline = spark.svg;
		this.areaPath = spark.areaPath;
		this.linePath = spark.linePath;
		this.hoverGuide = spark.hoverGuide;

		this.tooltip = el("div", {
			className: "daam-tooltip",
			role: "status",
			"aria-live": "polite",
		});
		this.hoverDot = el("div", { className: "daam-hover-dot", "aria-hidden": "true" });
		this.chartWrap = el(
			"div",
			{ className: "daam-chart-wrap" },
			this.tooltip,
			this.hoverDot,
			this.sparkline,
		);

		const leftCol = el(
			"div",
			{ className: "daam-col-left" },
			topStats,
			el(
				"div",
				{ className: "daam-chart-block" },
				el(
					"div",
					{ className: "daam-chart-header" },
					el(
						"div",
						{ className: "daam-chart-titles" },
						el("span", { className: "daam-section-title", textContent: "Price History" }),
						this.chartStoreLabel,
					),
					rangeTabs,
				),
				this.chartWrap,
			),
		);

		this.storeList = el("ul", { className: "daam-store-list" });
		const rightCol = el(
			"div",
			{ className: "daam-col-right" },
			el(
				"div",
				{ className: "daam-stores-header" },
				el("span", { className: "daam-section-title", textContent: "Compare Stores" }),
				el("span", {
					className: "daam-stores-hint",
					textContent: "Click a store to view chart",
				}),
			),
			this.storeList,
		);

		this.trackedView = el("div", { className: "daam-tracked-grid is-hidden" }, leftCol, rightCol);

		this.silentCopy = el("p", { className: "daam-silent-copy" });
		this.silentView = el(
			"div",
			{ className: "daam-silent-body" },
			el(
				"div",
				{ className: "daam-silent-heading" },
				el("span", { className: "daam-silent-dot", "aria-hidden": "true" }),
				el("span", { textContent: "Tracking price" }),
			),
			this.silentCopy,
		);

		// Quiet no-op button — no external redirect in consumer build.
		const reportButton = el("button", {
			type: "button",
			className: "daam-report-link",
			textContent: "Report price mismatch",
		});

		this.devMeta = import.meta.env.DEV
			? el("span", { className: "daam-dev-meta", textContent: "" })
			: null;

		const footer = el(
			"footer",
			{ className: "daam-popover-footer" },
			this.devMeta ?? false,
			reportButton,
		);

		this.popover = el(
			"section",
			{
				className: "daam-popover",
				id: "daam-popover",
				"data-state": "silent",
				role: "dialog",
				"aria-label": "Daam price history and store comparison",
			},
			this.trackedView,
			this.silentView,
			footer,
		);

		this.scopeEl.append(this.pill, this.popover);
		this.shadowRoot.replaceChildren(style, this.scopeEl);

		this.pill.addEventListener("click", () => {
			this.setPopoverOpen(!this.popoverOpen);
		});
		// Never let clicks inside the expanded popover bubble to the outside-click closer.
		this.popover.addEventListener("click", (event) => {
			event.stopPropagation();
		});
		this.chartWrap.addEventListener("pointermove", (event) => {
			this.handleChartPointer(event.clientX);
		});
		this.chartWrap.addEventListener("pointerdown", (event) => {
			this.handleChartPointer(event.clientX);
		});
		this.chartWrap.addEventListener("pointerleave", this.hideChartHover);

		document.addEventListener("keydown", this.onKeyDown);
		document.addEventListener("click", this.onDocumentClick);

		this.setTheme(initialTheme);
		this.setState(initialState);
	}

	setTheme(theme: DaamTheme): void {
		this.host.setAttribute("data-daam-theme", theme);
		this.scopeEl.setAttribute("data-daam-theme", theme);
	}

	setState(state: InlineWidgetState): void {
		const productChanged = state.productId !== this.lastRenderedProductId;
		this.currentState = state;
		this.lastRenderedProductId = state.productId;

		const summary = computePillSummary(state);
		this.visualState = summary.visualState;
		this.sortedStores = summary.sortedStores;

		this.pill.setAttribute("data-state", this.visualState);
		this.popover.setAttribute("data-state", this.visualState);
		this.pillText.textContent = summary.pillText;
		this.pill.setAttribute("aria-label", `Daam price intelligence: ${summary.pillText}`);

		const isSilent = this.visualState === "silent";
		this.trackedView.classList.toggle("is-hidden", isSilent);
		this.silentView.classList.toggle("is-hidden", !isSilent);

		if (isSilent) {
			const displayTitle = state.detail?.product.title || state.title || "";
			const displayPrice =
				typeof state.livePrice === "number" && state.livePrice > 0
					? state.livePrice
					: state.detail?.product.current_price;
			if (displayTitle && displayPrice) {
				this.silentCopy.textContent = `We just spotted ${displayTitle} at ${formatINR(displayPrice)}. Price history and store comparisons will appear here automatically as snapshots arrive.`;
			} else {
				this.silentCopy.textContent =
					"Price history and store comparisons will appear here automatically as snapshots arrive.";
			}
			this.selectedMarketplace = null;
			this.hideChartHover();
		} else {
			const keepsPrevious =
				!productChanged &&
				this.selectedMarketplace !== null &&
				this.sortedStores.some((s) => s.marketplace === this.selectedMarketplace);
			if (!keepsPrevious) {
				this.selectedMarketplace = summary.defaultStore?.marketplace ?? this.sortedStores[0]?.marketplace ?? null;
			}
			this.renderStores();
			this.renderSparkline();
		}

		if (import.meta.env.DEV && this.devMeta) {
			const parts = [
				state.productId ? `ASIN ${state.productId}` : "No ASIN",
				state.detail ? `${state.detail.stats.snapshotCount} snaps` : "no db row",
				state.extractionNote ?? "",
			].filter(Boolean);
			this.devMeta.textContent = parts.join(" · ");
		}
	}

	destroy(): void {
		document.removeEventListener("keydown", this.onKeyDown);
		document.removeEventListener("click", this.onDocumentClick);
	}

	private setPopoverOpen(open: boolean): void {
		this.popoverOpen = open;
		this.popover.classList.toggle("is-open", open);
		this.pill.setAttribute("aria-expanded", String(open));
		if (!open) {
			this.hideChartHover();
		}
	}

	private selectStore(marketplace: string): void {
		if (!this.sortedStores.some((s) => s.marketplace === marketplace)) {
			return;
		}
		this.selectedMarketplace = marketplace;
		// Toggle highlight in-place so clicked DOM nodes remain attached inside the popover.
		const rows = this.storeList.querySelectorAll(".daam-store-row");
		for (const row of rows) {
			const isSelected = row.getAttribute("data-store-id") === marketplace;
			row.classList.toggle("active-glass-box", isSelected);
			row.setAttribute("aria-pressed", String(isSelected));
		}
		this.renderSparkline();
	}

	private renderStores(): void {
		const title = this.currentState.detail?.product.title ?? this.currentState.title ?? "";
		this.storeList.replaceChildren();

		for (const store of this.sortedStores) {
			const isSelected = store.marketplace === this.selectedMarketplace;
			const li = el("li", {
				className: isSelected ? "daam-store-row active-glass-box" : "daam-store-row",
				"data-store-id": store.marketplace,
				role: "button",
				tabindex: "0",
				"aria-pressed": String(isSelected),
				"aria-label": `View ${store.marketplace} price history`,
			});

			const top = el(
				"div",
				{ className: "daam-store-top" },
				el("span", { className: "daam-store-name", textContent: store.marketplace }),
				el("span", {
					className: "daam-store-price",
					textContent: formatINR(store.current_price),
				}),
			);

			const etaText = store.in_stock
				? (store.delivery_eta?.trim() || "In stock")
				: "Out of stock";

			const visitHref =
				store.product_url?.trim() || buildStoreFallbackSearchUrl(store.marketplace, title);
			const visit = el("a", {
				className: "daam-visit-btn",
				href: visitHref,
				target: "_blank",
				rel: "noopener noreferrer",
				textContent: "Visit ↗",
			});
			visit.addEventListener("click", (event) => {
				event.stopPropagation();
			});

			const bottom = el(
				"div",
				{ className: "daam-store-bottom" },
				el("span", { className: "daam-store-eta", textContent: etaText }),
				visit,
			);

			li.append(top, bottom);
			li.addEventListener("click", () => this.selectStore(store.marketplace));
			li.addEventListener("keydown", (event) => {
				if (event.key === "Enter" || event.key === " ") {
					event.preventDefault();
					this.selectStore(store.marketplace);
				}
			});

			this.storeList.append(li);
		}
	}

	private renderSparkline(): void {
		const detail = this.currentState.detail;
		if (!detail || this.sortedStores.length === 0) {
			return;
		}
		const storeObj =
			this.sortedStores.find((s) => s.marketplace === this.selectedMarketplace) ??
			this.sortedStores[0];
		if (!storeObj) {
			return;
		}

		const series = getSeriesForStore(detail, storeObj, this.range);
		const { minPrice, maxPrice, coords } = computeChartCoords(series);
		this.points = coords;

		this.statLow.textContent = formatINR(minPrice);
		this.statHigh.textContent = formatINR(maxPrice);
		this.freshness.textContent = formatFreshness(storeObj.updated_at || detail.product.updated_at);
		this.chartStoreLabel.textContent = `${storeObj.marketplace} · ${this.range} trend`;

		const first = coords[0];
		const last = coords[coords.length - 1];
		if (!first || !last) {
			this.linePath.setAttribute("d", "");
			this.areaPath.setAttribute("d", "");
			this.hideChartHover();
			return;
		}

		if (coords.length === 1) {
			const lineD = `M 0 ${first.y.toFixed(1)} L ${CHART_W} ${first.y.toFixed(1)}`;
			const areaD = `${lineD} L ${CHART_W} 104 L 0 104 Z`;
			this.linePath.setAttribute("d", lineD);
			this.areaPath.setAttribute("d", areaD);
		} else {
			const lineD = coords
				.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
				.join(" ");
			const areaD = `${lineD} L ${last.x.toFixed(1)} 104 L ${first.x.toFixed(1)} 104 Z`;
			this.linePath.setAttribute("d", lineD);
			this.areaPath.setAttribute("d", areaD);
		}
		this.hideChartHover();
	}

	private readonly hideChartHover = (): void => {
		this.hoverGuide.setAttribute("opacity", "0");
		this.hoverDot.classList.remove("is-visible");
		this.tooltip.classList.remove("is-visible");
	};

	private handleChartPointer(clientX: number): void {
		if (this.points.length === 0) {
			return;
		}
		const wrapRect = this.chartWrap.getBoundingClientRect();
		const svgRect = this.sparkline.getBoundingClientRect();
		const relX = Math.max(0, Math.min(svgRect.width, clientX - svgRect.left));
		const targetSvgX = (relX / Math.max(svgRect.width, 1)) * CHART_W;

		const firstPoint = this.points[0];
		if (!firstPoint) {
			return;
		}
		let closest = firstPoint;
		let minDist = Math.abs(closest.x - targetSvgX);
		for (const pt of this.points) {
			const dist = Math.abs(pt.x - targetSvgX);
			if (dist < minDist) {
				minDist = dist;
				closest = pt;
			}
		}

		this.hoverGuide.setAttribute("x1", closest.x.toFixed(1));
		this.hoverGuide.setAttribute("x2", closest.x.toFixed(1));
		this.hoverGuide.setAttribute("opacity", "1");

		const dotLeft =
			svgRect.left - wrapRect.left + (closest.x / CHART_W) * svgRect.width;
		const dotTop =
			svgRect.top - wrapRect.top + (closest.y / CHART_H) * svgRect.height;
		this.hoverDot.style.left = `${dotLeft}px`;
		this.hoverDot.style.top = `${dotTop}px`;
		this.hoverDot.classList.add("is-visible");

		this.tooltip.textContent = `${closest.date} · ${formatINR(closest.price)}`;
		const clampedX = Math.max(58, Math.min(wrapRect.width - 58, dotLeft));
		this.tooltip.style.left = `${clampedX}px`;
		this.tooltip.classList.add("is-visible");
	}

	private readonly onKeyDown = (event: KeyboardEvent): void => {
		if (event.key === "Escape" && this.popoverOpen) {
			this.setPopoverOpen(false);
			this.pill.focus();
		}
	};

	private readonly onDocumentClick = (event: MouseEvent): void => {
		const path = typeof event.composedPath === "function" ? event.composedPath() : [];
		if (this.popoverOpen && !path.includes(this.host)) {
			this.setPopoverOpen(false);
		}
	};
}

export function buildWidgetStateFromPayload(
	productId: string | null,
	detail: LocalProductDetailResponse | null,
	payload: ProductPayload | null,
	extractionNote?: string,
): InlineWidgetState {
	return {
		productId: productId ?? payload?.productId ?? detail?.product.asin_or_sku ?? null,
		title: payload?.title || detail?.product.title,
		livePrice: payload?.dealPrice,
		detail,
		currentMarketplace: "Amazon",
		extractionNote,
	};
}
