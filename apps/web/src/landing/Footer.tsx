import { ISSUES_URL, LICENSE_URL, REPO_URL } from "./links";

interface FooterLink {
	label: string;
	href: string;
}

/** Only destinations that exist today; add Privacy and Terms here once those pages do. */
const FOOTER_LINKS: readonly FooterLink[] = [
	{ label: "How it works", href: "#how-it-works" },
	{ label: "Why trust it", href: "#why-trust-it" },
	{ label: "FAQ", href: "#faq" },
	{ label: "GitHub", href: REPO_URL },
	{ label: "Report an issue", href: ISSUES_URL },
	{ label: "MIT licence", href: LICENSE_URL },
];

export function Footer() {
	return (
		<footer className="border-t border-hairline-strong bg-canvas px-6 py-12 text-ink sm:px-10">
			<div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
				<div>
					<a
						href="#top"
						className="font-display text-4xl font-semibold leading-none tracking-[-0.025em]"
						aria-label="Daam, back to top"
					>
						Daam
					</a>
					<p className="mt-3 text-base text-ink-secondary">See if a deal is real before you buy.</p>
				</div>

				<nav aria-label="Footer">
					<ul className="flex flex-wrap gap-x-7 gap-y-3 text-sm font-medium md:max-w-md md:justify-end">
						{FOOTER_LINKS.map((link) => (
							<li key={link.label}>
								<a
									href={link.href}
									className="underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
								>
									{link.label}
								</a>
							</li>
						))}
					</ul>
				</nav>
			</div>

			<p className="mt-10 max-w-2xl text-sm leading-relaxed text-ink-secondary">
				Daam is an independent open-source project. It is not affiliated with, endorsed by or
				sponsored by Amazon or any other store.
			</p>
		</footer>
	);
}
