"use client";

import { useMemo, useState } from "react";
import type { PriceHistoryPoint, TimeframePeriod } from "@/lib/api";
import { formatINR } from "@/lib/format";

const DEFAULT_TIMEFRAMES: readonly TimeframePeriod[] = ["1M", "3M", "6M", "1Y"];

export interface PriceHistoryChartProps {
	points: readonly PriceHistoryPoint[];
	storeLabel: string;
	timeframe?: TimeframePeriod;
	onTimeframeChange?: (period: TimeframePeriod) => void;
	timeframes?: readonly TimeframePeriod[];
}

const WIDTH = 640;
const HEIGHT = 150;
const PAD_LEFT = 54;
const PAD_RIGHT = 18;
const PAD_TOP = 18;
const PAD_BOTTOM = 24;

function formatShortDate(iso?: string): string {
	if (!iso) return "";
	const ms = Date.parse(iso);
	if (!Number.isFinite(ms)) return "";
	return new Date(ms).toLocaleDateString("en-IN", {
		day: "numeric",
		month: "short",
	});
}

function formatFullDate(iso?: string): string {
	if (!iso) return "Recorded snapshot";
	const ms = Date.parse(iso);
	if (!Number.isFinite(ms)) return "Recorded snapshot";
	return new Date(ms).toLocaleDateString("en-IN", {
		day: "numeric",
		month: "short",
		year: "numeric",
	});
}

/**
 * Canonical zero-dependency inline SVG price trend chart.
 * Guards against sparse (< 2 points) and flat-line (min === max) series.
 */
export function PriceHistoryChart({
	points,
	storeLabel,
	timeframe = "3M",
	onTimeframeChange,
	timeframes = DEFAULT_TIMEFRAMES,
}: PriceHistoryChartProps) {
	const [activeIndex, setActiveIndex] = useState<number | null>(null);

	const validPoints = useMemo(
		() =>
			points.filter(
				(p) => typeof p.price === "number" && Number.isFinite(p.price) && p.price > 0,
			),
		[points],
	);

	const geometry = useMemo(() => {
		if (validPoints.length < 2) return null;

		const prices = validPoints.map((p) => p.price);
		const rawMin = Math.min(...prices);
		const rawMax = Math.max(...prices);

		// Guard against flat-line series (min === max) so Y coordinates never divide by zero.
		const padding =
			rawMin === rawMax
				? Math.max(100, Math.round(rawMin * 0.05))
				: Math.max(1, Math.round((rawMax - rawMin) * 0.12));

		const minY = Math.max(0, rawMin - padding);
		const maxY = rawMax + padding;
		const spanY = Math.max(1, maxY - minY);

		const plotW = WIDTH - PAD_LEFT - PAD_RIGHT;
		const plotH = HEIGHT - PAD_TOP - PAD_BOTTOM;

		const coords = validPoints.map((pt, idx) => {
			const x =
				validPoints.length === 1
					? PAD_LEFT + plotW / 2
					: PAD_LEFT + (idx / (validPoints.length - 1)) * plotW;
			const y = PAD_TOP + ((maxY - pt.price) / spanY) * plotH;
			return { x, y, point: pt };
		});

		const linePath = coords
			.map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
			.join(" ");

		const baselineY = PAD_TOP + plotH;
		const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)} ${baselineY} L${coords[0].x.toFixed(1)} ${baselineY} Z`;

		const midPrice = Math.round((minY + maxY) / 2);
		const yTicks = [
			{ value: maxY, y: PAD_TOP },
			{ value: midPrice, y: PAD_TOP + plotH / 2 },
			{ value: minY, y: baselineY },
		];

		return { coords, linePath, areaPath, yTicks };
	}, [validPoints]);

	const timeframeControls = onTimeframeChange && (
		<div className="flex items-center gap-1 rounded-full border border-hairline bg-surface-subtle p-1 text-[11px] font-semibold">
			{timeframes.map((period) => (
				<button
					key={period}
					type="button"
					onClick={() => onTimeframeChange(period)}
					className={`px-2.5 py-1 rounded-full cursor-pointer transition ${
						timeframe === period
							? "bg-primary text-on-primary"
							: "text-ink-secondary hover:text-ink"
					}`}
				>
					{period}
				</button>
			))}
		</div>
	);

	if (validPoints.length === 0) {
		return (
			<div className="flex flex-col gap-3">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<span className="text-xs font-semibold ink-primary">Price History</span>
					{timeframeControls}
				</div>
				<div className="flex items-center justify-center rounded-xl border border-hairline bg-surface-subtle/60 px-6 py-6 text-center text-sm text-ink-secondary">
					No price snapshots recorded in this timeframe yet.
				</div>
			</div>
		);
	}

	if (validPoints.length === 1 || !geometry) {
		const only = validPoints[0];
		return (
			<div className="flex flex-col gap-3">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<span className="text-xs font-semibold ink-primary">
						{storeLabel || "Price History"}
					</span>
					{timeframeControls}
				</div>
				<div className="flex flex-col items-center justify-center gap-1 rounded-xl border border-hairline bg-surface-subtle/60 px-6 py-6 text-center">
					<p className="text-sm font-medium text-ink">
						Only 1 price snapshot recorded for {storeLabel || "this store"} (
						{formatINR(only.price)} on {formatFullDate(only.timestamp)}).
					</p>
					<p className="text-xs text-ink-secondary">
						The trend chart will appear automatically as more price changes are tracked.
					</p>
				</div>
			</div>
		);
	}

	const hovered = activeIndex !== null ? geometry.coords[activeIndex] ?? null : null;
	const firstDate = formatShortDate(validPoints[0].timestamp);
	const lastDate = formatShortDate(validPoints[validPoints.length - 1].timestamp);
	const hoveredXPct = hovered ? (hovered.x / WIDTH) * 100 : 50;
	const hoveredYPct = hovered ? (hovered.y / HEIGHT) * 100 : 50;
	const flipTooltipBelow = hoveredYPct < 28;

	return (
		<div className="relative w-full">
			<div className="mb-1.5 flex min-h-6 flex-wrap items-center justify-between gap-2">
				<span className="text-xs font-semibold ink-primary">
					{storeLabel || "Price History"}
				</span>
				{timeframeControls}
			</div>

			<div className="relative w-full" onMouseLeave={() => setActiveIndex(null)}>
				{hovered && (
					<div
						role="tooltip"
						style={{
							left: `clamp(72px, ${hoveredXPct.toFixed(2)}%, calc(100% - 72px))`,
							top: flipTooltipBelow
								? `calc(${hoveredYPct.toFixed(2)}% + 10px)`
								: `calc(${hoveredYPct.toFixed(2)}% - 10px)`,
							transform: flipTooltipBelow
								? "translate(-50%, 0)"
								: "translate(-50%, -100%)",
							background: "var(--popover-surface)",
						}}
						className="pointer-events-none absolute z-10 whitespace-nowrap rounded-full border border-hairline px-2.5 py-1 text-[11px] font-semibold ink-primary shadow-md backdrop-blur-md"
					>
						{formatINR(hovered.point.price)} · {formatFullDate(hovered.point.timestamp)}
					</div>
				)}

				<svg
					viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
					className="block w-full h-[135px] overflow-visible"
					role="img"
					aria-label={`Price history chart for ${storeLabel || "product"}`}
				>
					<defs>
						<linearGradient id="daamPriceArea" x1="0" y1="0" x2="0" y2="1">
							<stop offset="0%" stopColor="currentColor" stopOpacity="0.14" />
							<stop offset="100%" stopColor="currentColor" stopOpacity="0.01" />
						</linearGradient>
					</defs>

					{geometry.yTicks.map((tick, i) => (
						<g key={i}>
							<line
								x1={PAD_LEFT}
								x2={WIDTH - PAD_RIGHT}
								y1={tick.y}
								y2={tick.y}
								stroke="var(--border-hairline)"
								strokeDasharray="3 3"
							/>
							<text
								x={PAD_LEFT - 8}
								y={tick.y + 4}
								textAnchor="end"
								className="fill-ink-muted text-[11px]"
							>
								{formatINR(tick.value)}
							</text>
						</g>
					))}

					<path d={geometry.areaPath} fill="url(#daamPriceArea)" className="text-ink" />
					<path
						d={geometry.linePath}
						fill="none"
						stroke="var(--color-ink)"
						strokeWidth="2.25"
						strokeLinecap="round"
						strokeLinejoin="round"
					/>

					{geometry.coords.map((c, idx) => {
						const isActive = idx === activeIndex;
						return (
							<circle
								key={`${c.point.index}-${idx}`}
								cx={c.x}
								cy={c.y}
								r={isActive ? 5 : 3.25}
								fill={isActive ? "var(--color-ink)" : "var(--color-surface)"}
								stroke="var(--color-ink)"
								strokeWidth="2"
								tabIndex={0}
								role="button"
								aria-label={`${formatINR(c.point.price)} on ${formatFullDate(c.point.timestamp)}`}
								onMouseEnter={() => setActiveIndex(idx)}
								onFocus={() => setActiveIndex(idx)}
								onClick={() => setActiveIndex(idx)}
								className="cursor-pointer outline-none"
							/>
						);
					})}

					{firstDate && (
						<text
							x={PAD_LEFT}
							y={HEIGHT - 4}
							textAnchor="start"
							className="fill-ink-muted text-[11px]"
						>
							{firstDate}
						</text>
					)}
					{lastDate && (
						<text
							x={WIDTH - PAD_RIGHT}
							y={HEIGHT - 4}
							textAnchor="end"
							className="fill-ink-muted text-[11px]"
						>
							{lastDate}
						</text>
					)}
				</svg>
			</div>
		</div>
	);
}
