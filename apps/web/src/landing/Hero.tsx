import { HeroProductMock } from "./HeroProductMock";
import { REPO_URL } from "./links";

export function Hero() {
	return (
		<section
			id="top"
			className="relative isolate flex min-h-[calc(100svh-5.5rem)] flex-col overflow-x-clip bg-canvas-glow text-ink [--gutter:1.5rem] sm:[--gutter:2.5rem]"
		>
			<div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-center gap-12 px-(--gutter) pt-6 pb-12 sm:pt-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)] lg:gap-10">
				{/* 75% Text Column */}
				<div className="@container min-w-0">
					<h1>
						{/*
						 * Masthead wordmark scoped to the 75% text column (@container) so it
						 * fills its column cleanly without overlapping the cards column.
						 */}
						<span className="pointer-events-none -ml-[0.031em] block select-none whitespace-nowrap font-display text-[clamp(22cqw,calc(125svh-535px),calc(100cqw/2.559))] font-semibold leading-[0.8] tracking-[-0.025em]">
							Daam
						</span>
						<span className="sr-only">: </span>
						<span className="mt-6 block text-5xl font-bold leading-[0.95] tracking-[-0.03em] sm:text-6xl lg:mt-8 lg:text-7xl">
							no fake
							<br />
							discounts
						</span>
					</h1>

					<p className="mt-5 max-w-sm text-lg text-ink-secondary lg:mt-6">
						See if a deal is real before you buy.
					</p>

					<div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
						<a
							href={REPO_URL}
							className="inline-flex h-14 items-center rounded-full border border-primary bg-primary px-8 text-lg font-semibold text-on-primary shadow-pill-dark transition hover:-translate-y-px hover:opacity-90 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
						>
							Get it on GitHub
						</a>
						<span className="text-sm text-ink-secondary">Free for shoppers. Built for Indian stores.</span>
					</div>
				</div>

				{/* 25% Cards Column */}
				<div className="flex min-w-0 items-center justify-center lg:justify-end">
					<HeroProductMock className="rotate-2 motion-safe:animate-rise lg:origin-center lg:scale-[0.88] xl:scale-95" />
				</div>
			</div>
		</section>
	);
}
