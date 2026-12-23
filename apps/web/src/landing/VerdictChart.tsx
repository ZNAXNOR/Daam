import type { VerdictTone } from "./VerdictChip";

/**
 * Small explanatory chart for one verdict: a 90-day price line drawn against the
 * product's usual price, with a band marking the range the verdict rules treat as normal.
 */

/** One recorded price: `day` runs 0 (90 days ago) to 90 (today); `ratio` is price ÷ usual price. */
export type PricePoint = readonly [day: number, ratio: number];

const WIDTH = 240;
const HEIGHT = 80;
const HISTORY_DAYS = 90;
/** Vertical scale, as ratios of the usual price. Wide enough for every example line. */
const RATIO_MAX = 1.4;
const RATIO_MIN = 0.72;
const PAD_X = 6;

const TONE_FILL: Record<VerdictTone, string> = {
	positive: "var(--color-positive)",
	neutral: "var(--color-ink-muted)",
	warning: "var(--color-warning)",
	negative: "var(--color-negative)",
};

function x(day: number): number {
	return PAD_X + (day / HISTORY_DAYS) * (WIDTH - PAD_X * 2);
}

function y(ratio: number): number {
	return ((RATIO_MAX - ratio) / (RATIO_MAX - RATIO_MIN)) * HEIGHT;
}

interface VerdictChartProps {
	points: readonly PricePoint[];
	tone: VerdictTone;
	/** Half-width of the normal band, e.g. 0.1 for ±10% around the usual price. */
	band: number;
	/** Read by screen readers in place of the drawing. */
	description: string;
}

export function VerdictChart({ points, tone, band, description }: VerdictChartProps) {
	const path = points
		.map(([day, ratio], index) => `${index === 0 ? "M" : "L"}${x(day).toFixed(1)} ${y(ratio).toFixed(1)}`)
		.join(" ");
	const last = points[points.length - 1] ?? ([HISTORY_DAYS, 1] as const);

	return (
		<svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" role="img" aria-label={description}>
			<rect
				x="0"
				y={y(1 + band)}
				width={WIDTH}
				height={y(1 - band) - y(1 + band)}
				rx="4"
				fill="var(--color-surface-subtle)"
			/>
			<line
				x1="0"
				x2={WIDTH}
				y1={y(1)}
				y2={y(1)}
				stroke="var(--color-hairline-strong)"
				strokeWidth="1"
				strokeDasharray="3 4"
			/>
			<path
				d={path}
				fill="none"
				stroke="var(--color-ink)"
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			{/* The white ring keeps the "today" dot readable where it sits on the line. */}
			<circle
				cx={x(last[0])}
				cy={y(last[1])}
				r="4.5"
				fill={TONE_FILL[tone]}
				stroke="var(--color-surface)"
				strokeWidth="2"
			/>
		</svg>
	);
}
