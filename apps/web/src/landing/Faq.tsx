/*
 * Answers describe what the code on this branch does today. The source behind each
 * one is noted beside it; re-check an answer when that code changes.
 */

interface FaqItem {
	question: string;
	answer: string;
}

const FAQ_ITEMS: readonly FaqItem[] = [
	{
		// `matches` in apps/extension/entrypoints/amazon.content.ts; search and carousel
		// badges come from src/harvesting/batchHarvester.ts.
		question: "Which stores does Daam work on?",
		answer:
			"Daam compares prices across Indian e-commerce, quick-commerce, pharmacy, and lab platforms: Amazon.in, Flipkart, Blinkit, Zepto, Swiggy Instamart, BigBasket, Tata 1mg, PharmEasy, Truemeds, Netmeds, and Orange Health.",
	},
	{
		// `build` and `build:firefox` in apps/extension/package.json.
		question: "Which browsers does it support?",
		answer: "It is built for Chrome and Firefox.",
	},
	{
		question: "Is it free?",
		answer:
			"Yes. Free for shoppers. Price verdicts and store comparisons are strictly objective and never pay-to-rank.",
	},
	{
		// GEMINI.md, "Extraction & Vision Rules": extraction happens in the user's browser.
		question: "Where do the prices come from?",
		answer:
			"From the people who use it. When someone with Daam opens a product or search page on a supported store, the prices shown there are added to a shared history. Daam's servers never visit the stores themselves.",
	},
	{
		// `createVerdict` in apps/web/src/db/queries.ts; chip states in Chip.ts.
		question: "Why does a product say “Tracking Started” or “No data”?",
		answer:
			"“Tracking Started” means Daam has only just begun recording that product, so there is no history to compare with yet. A full verdict needs a week of history or six recorded prices. “No data” shows while Daam is loading, or when it could not read the price or reach its server.",
	},
	{
		// `createReportButton` in the popover (Popover.ts) opens a GitHub issue.
		question: "What if a verdict looks wrong?",
		answer:
			"A verdict is arithmetic on the prices Daam has recorded, so a gap in the history can mislead it. The price-history popover has a report link that opens an issue on GitHub.",
	},
	{
		// apps/web/app/api/v1/export/daily/route.ts exists but is a private scheduled job.
		question: "Can I download the price data?",
		answer: "Not yet. Open data downloads are planned, but there is no public download today.",
	},
];

export function Faq() {
	return (
		<section
			id="faq"
			aria-labelledby="faq-title"
			className="scroll-mt-28 bg-canvas px-6 py-24 text-ink sm:px-10 lg:py-32"
		>
			<div className="grid gap-10 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
				<div>
					<p className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-secondary">
						FAQ
					</p>
					<h2
						id="faq-title"
						className="mt-4 text-balance text-4xl font-bold leading-[1.02] tracking-[-0.03em] sm:text-5xl lg:text-6xl"
					>
						Questions people ask
					</h2>
				</div>

				<div className="border-t border-hairline-strong">
					{FAQ_ITEMS.map((item) => (
						<details key={item.question} className="group border-b border-hairline-strong">
							<summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-6 text-xl font-bold tracking-[-0.01em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink [&::-webkit-details-marker]:hidden">
								{item.question}
								{/* A plus that turns into a cross when the answer is open. */}
								<span className="mt-1 grid h-7 w-7 flex-none place-items-center rounded-full border border-hairline-strong transition-transform duration-200 group-open:rotate-45">
									<svg
										viewBox="0 0 12 12"
										className="h-3 w-3"
										fill="none"
										stroke="currentColor"
										strokeWidth="1.8"
										strokeLinecap="round"
										aria-hidden="true"
									>
										<path d="M6 1v10M1 6h10" />
									</svg>
								</span>
							</summary>
							<p className="max-w-2xl pb-7 text-base leading-relaxed text-ink-secondary">
								{item.answer}
							</p>
						</details>
					))}
				</div>
			</div>
		</section>
	);
}
