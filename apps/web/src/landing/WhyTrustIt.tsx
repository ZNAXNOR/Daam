import type { ReactNode } from "react";
import { REPO_URL } from "./links";

/*
 * Every statement in this section is a promise about what the code does. Each was
 * checked against the source noted beside it; re-check before changing the wording
 * or after changing that code.
 */

interface TrustPoint {
	title: string;
	body: string;
	icon: ReactNode;
}

const ICON_PROPS = {
	viewBox: "0 0 24 24",
	fill: "none",
	stroke: "currentColor",
	strokeWidth: 1.8,
	strokeLinecap: "round",
	strokeLinejoin: "round",
	className: "h-5 w-5",
	"aria-hidden": true,
} as const;

const TRUST_POINTS: readonly TrustPoint[] = [
	{
		// No auth code, user ID or install ID exists in apps/extension or apps/web.
		title: "No account",
		body: "There is no sign-up and no login, and the extension never creates an ID for you.",
		icon: (
			<svg {...ICON_PROPS}>
				<circle cx="12" cy="8" r="3.5" />
				<path d="M5 20a7 7 0 0 1 14 0" />
				<path d="M4 4l16 16" />
			</svg>
		),
	},
	{
		// Content scripts match store pages only; see `matches` in entrypoints/*.content.ts
		// and the cart, checkout and account paths in src/config/exclusions.json.
		title: "Only store pages",
		body: "Daam runs on supported store pages and nowhere else. It switches itself off on cart, checkout, sign-in, order and account pages.",
		icon: (
			<svg {...ICON_PROPS}>
				<path d="M4 9l1.5-5h13L20 9" />
				<path d="M4 9v10h16V9" />
				<path d="M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9" />
			</svg>
		),
	},
	{
		// No affiliate tag or link rewriting anywhere in apps/extension.
		title: "No affiliate links",
		body: "Daam never rewrites a link or adds a referral tag, so it earns nothing when you buy.",
		icon: (
			<svg {...ICON_PROPS}>
				<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
				<path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
				<path d="M4 4l16 16" />
			</svg>
		),
	},
	{
		title: "Open source",
		body: "All of the code is public under the MIT licence, so anyone can check these claims.",
		icon: (
			<svg {...ICON_PROPS}>
				<path d="M8 8l-4 4 4 4" />
				<path d="M16 8l4 4-4 4" />
				<path d="M13.5 5l-3 14" />
			</svg>
		),
	},
];

/** Fields of `ProductPayload` in packages/contracts/src/product.ts, in plain words. */
const SENT: readonly string[] = [
	"Product ID and title",
	"Price, list price and coupons",
	"Seller name and stock status",
	"Brand, category, rating, reviews and sales rank",
	"The product image's address and a fingerprint of it",
];

/** Things the payload and the database schema (apps/web/src/db/schema.ts) have no field for. */
const NEVER_SENT: readonly string[] = [
	"Your name, email or any account",
	"Cookies or passwords",
	"The address of the page you were on",
	"Anything from other websites",
];

function ListMark({ sent }: { sent: boolean }) {
	return (
		<svg
			viewBox="0 0 16 16"
			className="mt-1 h-4 w-4 flex-none"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			{sent ? <path d="m3 8.5 3 3 7-7" /> : <path d="m4 4 8 8m0-8-8 8" />}
		</svg>
	);
}

export function WhyTrustIt() {
	return (
		<section
			id="why-trust-it"
			aria-labelledby="why-trust-it-title"
			className="scroll-mt-28 bg-canvas px-6 py-24 text-ink sm:px-10 lg:py-32"
		>
			<p className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-secondary">
				Why trust it
			</p>
			<h2
				id="why-trust-it-title"
				className="mt-4 max-w-5xl text-balance text-4xl font-bold leading-[1.02] tracking-[-0.03em] sm:text-5xl lg:text-6xl"
			>
				It watches prices, not people
			</h2>
			<p className="mt-6 max-w-2xl text-lg text-ink-secondary">
				Daam needs to see what products cost. It does not need to know who is looking, so it
				was built without any way to find out.
			</p>

			<div className="mt-12 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
				<ul className="grid gap-5 sm:grid-cols-2">
					{TRUST_POINTS.map((point) => (
						<li
							key={point.title}
							className="rounded-3xl border border-hairline bg-surface p-6 shadow-glass sm:p-7"
						>
							<span className="grid h-10 w-10 place-items-center rounded-full bg-surface-subtle text-ink">
								{point.icon}
							</span>
							<h3 className="mt-5 text-xl font-bold tracking-[-0.01em]">{point.title}</h3>
							<p className="mt-2 text-base leading-relaxed text-ink-secondary">{point.body}</p>
						</li>
					))}
				</ul>

				<div className="flex flex-col rounded-3xl bg-primary p-6 text-on-primary shadow-modal sm:p-8">
					<h3 className="text-xl font-bold tracking-[-0.01em]">What leaves your browser</h3>
					<div className="mt-6 grid gap-8 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
						<div>
							<p className="text-sm font-semibold uppercase tracking-[0.12em] text-on-primary/60">
								Sent
							</p>
							<ul className="mt-3 space-y-2.5">
								{SENT.map((item) => (
									<li key={item} className="flex gap-2.5 leading-snug">
										<ListMark sent />
										{item}
									</li>
								))}
							</ul>
						</div>
						<div>
							<p className="text-sm font-semibold uppercase tracking-[0.12em] text-on-primary/60">
								Never sent
							</p>
							<ul className="mt-3 space-y-2.5">
								{NEVER_SENT.map((item) => (
									<li key={item} className="flex gap-2.5 leading-snug">
										<ListMark sent={false} />
										{item}
									</li>
								))}
							</ul>
						</div>
					</div>
					{/* apps/web/app/api/v1/report/route.ts: `sanitizePageUrl` keeps origin + path only. */}
					<p className="mt-8 border-t border-on-primary/15 pt-5 text-sm leading-relaxed text-on-primary/70 lg:mt-auto">
						One exception: if you report a broken page, its address is sent so the problem can
						be found, and everything after the &ldquo;?&rdquo; is dropped before it is saved.
					</p>
					<a
						href={REPO_URL}
						className="mt-5 inline-flex w-fit items-center gap-2 text-sm font-semibold underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-on-primary"
					>
						Read the code on GitHub
						<span aria-hidden="true">&rarr;</span>
					</a>
				</div>
			</div>
		</section>
	);
}
