import { HeroProductMock } from "./HeroProductMock";
import { REPO_URL } from "./links";

export function Hero() {
	return (
		<section
			id="top"
			className="@container relative isolate flex min-h-svh flex-col overflow-x-clip bg-canvas-glow text-ink [--gutter:1.5rem] sm:[--gutter:2.5rem]"
		>
			{/* z-10: the wordmark's tall, mostly empty text box overlaps this row and would swallow clicks. */}
			<header className="relative z-10 flex items-center justify-between px-(--gutter) pt-6 sm:pt-8">
				<a
					href="/"
					className="font-display text-3xl font-semibold leading-none tracking-[-0.025em] text-ink"
					aria-label="Daam home"
				>
					Daam
				</a>
				<nav aria-label="Primary" className="flex items-center gap-5 sm:gap-7">
					<a href="#how-it-works" className="text-sm font-medium text-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
						How it works
					</a>
					{/* The row is too narrow for every link on a phone; the footer repeats them all. */}
					<a href="#why-trust-it" className="hidden md:inline text-sm font-medium text-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
						Why trust it
					</a>
					<a href="#faq" className="hidden md:inline text-sm font-medium text-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
						FAQ
					</a>
					<a
						href={REPO_URL}
						className="inline-flex h-10 items-center rounded-full border border-hairline bg-surface/90 px-5 text-sm font-medium text-ink shadow-pill-light transition hover:-translate-y-px hover:border-hairline-strong hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
					>
						GitHub
					</a>
				</nav>
			</header>

			<div className="flex flex-1 flex-col px-(--gutter) pb-12">
				<h1>
					{/*
					 * Masthead wordmark in the logo's Playfair Display SemiBold at -0.025em tracking.
					 * In em units its ink starts 0.031 in and is 2.559 wide, so the negative margin
					 * and the clamp's upper bound make it run exactly from gutter to gutter (cqw, not
					 * vw, so a scrollbar does not skew it). The svh-based middle value shrinks it on
					 * short screens so the button stays above the fold.
					 */}
					<span className="pointer-events-none -ml-[0.031em] block select-none whitespace-nowrap font-display text-[clamp(22cqw,calc(125svh-535px),calc((100cqw-2*var(--gutter))/2.559))] font-semibold leading-[0.8] tracking-[-0.025em]">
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
					<span className="text-sm text-ink-secondary">Free, open source, no account.</span>
				</div>

				{/*
				 * Below `lg` the example sits in the page flow under the copy. From `lg` it is
				 * pinned bottom-right and overlaps the wordmark, like a product shot.
				 */}
				<HeroProductMock className="mx-auto mt-14 rotate-2 motion-safe:animate-rise lg:absolute lg:bottom-[5svh] lg:right-[6vw] lg:mx-0 lg:mt-0 lg:origin-bottom-right lg:rotate-3 lg:[@media(max-height:780px)]:scale-[0.82]" />
			</div>
		</section>
	);
}
