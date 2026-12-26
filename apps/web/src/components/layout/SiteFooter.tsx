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
		<footer
			data-site-footer=""
			className="relative z-10 mt-auto border-t hairline-border bg-transparent px-6 py-3 sm:px-10"
		>
			<div className="mx-auto flex max-w-[1380px] flex-col gap-2 text-[11.5px] sm:flex-row sm:items-center sm:justify-between">
				<p className="leading-relaxed ink-muted opacity-65">
					© 2026 Daam. Independent shopping search engine — not affiliated with listed stores.
				</p>

				<nav aria-label="Footer">
					<ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-medium">
						{footerLinks.map((link) => {
							const isMailto = link.href.startsWith("mailto:");
							const linkClass =
								"ink-muted opacity-65 transition hover:opacity-100 hover:ink-secondary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink";
							return (
								<li key={link.label}>
									{link.external ? (
										<a
											href={link.href}
											target="_blank"
											rel="noopener noreferrer"
											className={linkClass}
										>
											{link.label}
										</a>
									) : isMailto ? (
										<a href={link.href} className={linkClass}>
											{link.label}
										</a>
									) : (
										<Link href={link.href} className={linkClass}>
											{link.label}
										</Link>
									)}
								</li>
							);
						})}
					</ul>
				</nav>
			</div>
		</footer>
	);
}
