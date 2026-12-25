"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
	SITE_FOOTER_LINKS,
	SITE_SIGNED_IN_FOOTER_LINKS,
} from "@/src/config/navigation";
import { authClient } from "@/src/lib/auth/client";

export function SiteFooter() {
	const { data: session } = authClient.useSession();
	const [mounted, setMounted] = useState(false);

	useEffect(() => {
		setMounted(true);
	}, []);

	const isSignedIn = mounted && Boolean(session?.user);
	const footerLinks = isSignedIn ? SITE_SIGNED_IN_FOOTER_LINKS : SITE_FOOTER_LINKS;

	return (
		<footer className="mt-auto border-t border-hairline-strong bg-canvas px-6 py-12 text-ink sm:px-10">
			<div className="mx-auto max-w-7xl">
				<div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
					<div>
						<Link
							href="/"
							className="font-display text-4xl font-semibold leading-none tracking-[-0.025em] text-ink no-underline"
							aria-label="Daam home"
						>
							Daam
						</Link>
						<p className="mt-3 text-base text-ink-secondary">
							See if a deal is real before you buy.
						</p>
					</div>

					<nav aria-label="Footer">
						<ul className="flex flex-wrap gap-x-7 gap-y-3 text-sm font-medium md:max-w-lg md:justify-end">
							{footerLinks.map((link) => (
								<li key={link.label}>
									{link.external ? (
										<a
											href={link.href}
											target="_blank"
											rel="noopener noreferrer"
											className="underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
										>
											{link.label}
										</a>
									) : (
										<Link
											href={link.href}
											className="underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
										>
											{link.label}
										</Link>
									)}
								</li>
							))}
						</ul>
					</nav>
				</div>

				<p className="mt-10 max-w-2xl text-sm leading-relaxed text-ink-secondary">
					Daam is an independent open-source project. It is not affiliated with, endorsed by
					or sponsored by Amazon or any other store.
				</p>
			</div>
		</footer>
	);
}
