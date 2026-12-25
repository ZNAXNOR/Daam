import { VerdictChip } from "./VerdictChip";

/**
 * Static illustration of the extension at work: a store listing claiming a big
 * discount, with Daam's Layer 1 chip and Layer 2 popover on top. Sizes and layout copy
 * the real chip and popover (apps/extension/src/ui/components); colours follow the
 * monochrome web palette, with only the verdict dot and discount kept in colour.
 */

/** Example 90-day effective prices in INR, oldest first. The last one is "current". */
const EXAMPLE_PRICES: readonly number[] = [
	1899, 1899, 1849, 1899, 1999, 1899, 1799, 1849, 1899, 1899, 2099, 1999, 1899, 1999,
];
/** The listing's strikethrough price; far above anything in the history, hence the verdict. */
const EXAMPLE_MRP = 4999;

const SPARKLINE_WIDTH = 288;
const SPARKLINE_HEIGHT = 72;

interface PriceMetric {
	label: string;
	value: number;
}

function formatInr(value: number): string {
	return new Intl.NumberFormat("en-IN", {
		style: "currency",
		currency: "INR",
		maximumFractionDigits: 0,
	}).format(value);
}

function median(values: readonly number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	const upper = sorted[middle] ?? 0;
	const lower = sorted[middle - 1] ?? upper;
	return sorted.length % 2 === 0 ? (lower + upper) / 2 : upper;
}

/** Same scaling as the extension's `createSparkline`, so the line has the real shape. */
function sparklinePath(prices: readonly number[]): string {
	const minimum = Math.min(...prices);
	const maximum = Math.max(...prices);
	const range = maximum - minimum || 1;
	return prices
		.map((price, index) => {
			const x = 4 + (index / Math.max(1, prices.length - 1)) * (SPARKLINE_WIDTH - 8);
			const y = 8 + ((maximum - price) / range) * (SPARKLINE_HEIGHT - 20);
			return `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
		})
		.join(" ");
}

function HeadphonesArt() {
	return (
		<svg viewBox="0 0 120 120" className="h-28 w-28" fill="none" aria-hidden="true">
			<path
				d="M24 70V58a36 36 0 0 1 72 0v12"
				stroke="var(--color-ink)"
				strokeWidth="6"
				strokeLinecap="round"
			/>
			<rect x="14" y="64" width="22" height="38" rx="10" fill="var(--color-ink)" />
			<rect x="84" y="64" width="22" height="38" rx="10" fill="var(--color-ink)" />
			<rect x="20" y="72" width="6" height="22" rx="3" fill="var(--color-ink-muted)" />
			<rect x="94" y="72" width="6" height="22" rx="3" fill="var(--color-ink-muted)" />
		</svg>
	);
}

export function HeroProductMock({ className = "" }: { className?: string }) {
	const currentPrice = EXAMPLE_PRICES[EXAMPLE_PRICES.length - 1] ?? 0;
	const discountPercent = Math.round((1 - currentPrice / EXAMPLE_MRP) * 100);
	const metrics: readonly PriceMetric[] = [
		{ label: "Current", value: currentPrice },
		{ label: "90d Min", value: Math.min(...EXAMPLE_PRICES) },
		{ label: "90d Max", value: Math.max(...EXAMPLE_PRICES) },
		{ label: "90d Median", value: median(EXAMPLE_PRICES) },
	];

	return (
		<div
			role="img"
			aria-label={`Example: headphones advertised at ${discountPercent}% off. Daam's badge reads “List Price Inflated”, because the price has stayed close to ${formatInr(currentPrice)} for 90 days.`}
			className={`relative w-[300px] pb-[256px] text-left text-ink sm:w-[340px] ${className}`}
		>
			{/* Store listing */}
			<div
				aria-hidden="true"
				className="rounded-2xl bg-surface p-4 shadow-modal"
			>
				<div className="grid h-32 place-items-center rounded-xl bg-surface-subtle">
					<HeadphonesArt />
				</div>
				<p className="mt-3 text-sm leading-snug">
					Wireless Over-Ear Headphones with Noise Cancelling
				</p>
				<p className="mt-2 flex items-baseline gap-2">
					<span className="text-xl font-light text-negative">-{discountPercent}%</span>
					<span className="text-2xl font-semibold">{formatInr(currentPrice)}</span>
				</p>
				<p className="text-xs text-ink-secondary">
					M.R.P.: <s>{formatInr(EXAMPLE_MRP)}</s>
				</p>

				{/*
				 * Layers 1 and 2, sized as in Chip.ts and Popover.ts. The popover hangs 8px under
				 * the chip, as it does on a store page, so the verdict stays readable above it.
				 */}
				<div className="relative mt-3">
					<VerdictChip tone="negative" label="List Price Inflated" detail={formatInr(currentPrice)} />

					<div className="absolute -left-8 top-full mt-2 w-[280px] rounded-lg border border-hairline-strong bg-surface p-4 text-[13px] leading-[1.4] shadow-modal sm:-left-20 sm:w-[320px]">
						<p className="mb-3 text-sm font-bold">Price history</p>
						<div className="grid grid-cols-2 gap-3">
							{metrics.map((metric) => (
								<div key={metric.label} className="flex flex-col gap-0.5">
									<span className="text-[11px] text-ink-secondary">{metric.label}</span>
									<strong>{formatInr(metric.value)}</strong>
								</div>
							))}
						</div>
						<svg
							viewBox={`0 0 ${SPARKLINE_WIDTH} ${SPARKLINE_HEIGHT}`}
							className="my-3 block h-[72px] w-full"
						>
							<path
								d={sparklinePath(EXAMPLE_PRICES)}
								fill="none"
								stroke="var(--color-ink)"
								strokeWidth="2.5"
								strokeLinecap="round"
								strokeLinejoin="round"
							/>
						</svg>
						<p className="text-ink-secondary">
							{EXAMPLE_PRICES.length} recorded price points
						</p>
					</div>
				</div>
			</div>
		</div>
	);
}
