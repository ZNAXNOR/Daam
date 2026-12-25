import { type PricePoint, VerdictChart } from "./VerdictChart";
import { VerdictChip, type VerdictTone } from "./VerdictChip";

/*
 * The numbers in this section restate the verdict rules in `createVerdict`
 * (apps/web/src/db/queries.ts): HISTORY_WINDOW_MS, PRICE_DEVIATION_RATIO and
 * RECENT_SPIKE_WINDOW_MS. That module is server-only, so they are repeated here;
 * change both together or the page will describe rules the product no longer follows.
 */
const HISTORY_DAYS = 90;
const DEVIATION_RATIO = 0.1;
const DEVIATION_PERCENT = DEVIATION_RATIO * 100;

interface VerdictExample {
	tone: VerdictTone;
	/** Exactly the label the API returns for this verdict. */
	label: string;
	rule: string;
	/** Illustrative history that would earn this verdict under the rules above. */
	points: readonly PricePoint[];
	chartDescription: string;
}

const VERDICTS: readonly VerdictExample[] = [
	{
		tone: "positive",
		label: "True Deal",
		rule: `Today's price is at least ${DEVIATION_PERCENT}% below the usual price.`,
		points: [
			[0, 1], [10, 1.02], [20, 0.98], [32, 1], [44, 1.03], [56, 1], [68, 0.97], [80, 1], [86, 1],
			[87, 0.8], [90, 0.8],
		],
		chartDescription:
			"Example chart: the price stays near its usual level for 90 days, then drops well below it today.",
	},
	{
		tone: "neutral",
		label: "Fair Price",
		rule: `Today's price is within ${DEVIATION_PERCENT}% of the usual price.`,
		points: [
			[0, 1], [10, 1.04], [20, 0.97], [32, 1], [44, 1.06], [56, 1.02], [68, 0.95], [80, 1],
			[86, 0.98], [90, 1.03],
		],
		chartDescription:
			"Example chart: the price moves slightly up and down for 90 days and stays close to its usual level today.",
	},
	{
		tone: "negative",
		label: "List Price Inflated",
		rule: `In the past week the price sat ${DEVIATION_PERCENT}% or more above usual, or the crossed-out price was raised by ${DEVIATION_PERCENT}% or more.`,
		points: [
			[0, 1], [12, 1], [24, 0.98], [36, 1], [48, 1.02], [60, 1], [72, 0.99], [84, 1], [85, 1.32],
			[88, 1.32], [89, 1], [90, 1],
		],
		chartDescription:
			"Example chart: the price stays at its usual level, jumps sharply a few days ago, then returns to the usual level today.",
	},
];

interface Step {
	title: string;
	body: string;
	/** Set when the step describes something that is not built yet. */
	comingSoon?: boolean;
}

const STEPS: readonly Step[] = [
	{
		title: "A badge under the price",
		body: "Open a product on Amazon India and Daam adds its verdict right below the price.",
	},
	{
		title: "The history in one click",
		body: `Click the badge for the ${HISTORY_DAYS}-day low, high and median, with a trend line.`,
	},
	{
		title: "The full picture on the web hub",
		body: "Multi-year charts, price-drop alerts and open data downloads.",
		comingSoon: true,
	},
];

export function HowItWorks() {
	return (
		<section
			id="how-it-works"
			aria-labelledby="how-it-works-title"
			className="scroll-mt-28 bg-canvas px-6 py-24 text-ink sm:px-10 lg:py-32"
		>
			<p className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-secondary">
				How it works
			</p>
			<h2
				id="how-it-works-title"
				className="mt-4 max-w-5xl text-balance text-4xl font-bold leading-[1.02] tracking-[-0.03em] sm:text-5xl lg:text-6xl"
			>
				How Daam checks a discount
			</h2>
			<p className="mt-6 max-w-2xl text-lg text-ink-secondary">
				Daam keeps {HISTORY_DAYS} days of recorded prices for each product and takes the middle
				one as its usual price. The badge tells you how today&rsquo;s price compares.
			</p>

			<ul className="mt-12 grid gap-5 md:grid-cols-3">
				{VERDICTS.map((verdict) => (
					<li
						key={verdict.label}
						className="flex flex-col rounded-3xl border border-hairline bg-surface p-6 shadow-glass sm:p-7"
					>
						<VerdictChart
							points={verdict.points}
							tone={verdict.tone}
							band={DEVIATION_RATIO}
							description={verdict.chartDescription}
						/>
						<div className="mt-6">
							<VerdictChip tone={verdict.tone} label={verdict.label} />
						</div>
						<p className="mt-4 text-base leading-relaxed text-ink-secondary">{verdict.rule}</p>
					</li>
				))}
			</ul>

			<div className="mt-6 flex flex-col gap-3 text-sm text-ink-secondary lg:flex-row lg:items-start lg:justify-between lg:gap-10">
				<p className="flex flex-wrap items-center gap-x-5 gap-y-2">
					<span className="inline-flex items-center gap-2">
						<span className="w-6 border-t border-dashed border-ink-muted" />
						Usual price
					</span>
					<span className="inline-flex items-center gap-2">
						<span className="h-3.5 w-6 rounded-sm bg-surface-subtle ring-1 ring-hairline-strong" />
						Within {DEVIATION_PERCENT}% of it
					</span>
					<span className="inline-flex items-center gap-2">
						<span className="h-0.5 w-6 rounded-full bg-ink" />
						Price over {HISTORY_DAYS} days, ending today
					</span>
				</p>
				<p className="max-w-xl lg:text-right">
					A product needs a week of history, or six recorded prices, before it gets one of
					these. Until then the badge reads Tracking Started, Lowest Seen, Highest Seen or
					Steady.
				</p>
			</div>

			<h3 className="mt-24 text-2xl font-bold tracking-[-0.02em] sm:text-3xl">Where you see it</h3>
			<ol className="mt-8 grid gap-10 md:grid-cols-3 md:gap-5">
				{STEPS.map((step, index) => (
					<li key={step.title} className="border-t border-hairline-strong pt-6">
						<span className="grid h-9 w-9 place-items-center rounded-full bg-primary text-sm font-semibold text-on-primary">
							{index + 1}
						</span>
						<p className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xl font-bold tracking-[-0.01em]">
							{step.title}
							{step.comingSoon ? (
								<span className="rounded-full border border-hairline-strong px-2.5 py-0.5 text-xs font-semibold tracking-normal text-ink-secondary">
									Coming soon
								</span>
							) : null}
						</p>
						<p className="mt-2 max-w-sm text-base leading-relaxed text-ink-secondary">
							{step.body}
						</p>
					</li>
				))}
			</ol>
		</section>
	);
}
