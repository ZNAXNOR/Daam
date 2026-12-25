"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, ExternalLink, Pin } from "lucide-react";
import { detectDaamExtension } from "@/lib/extension";
import { authClient } from "@/src/lib/auth/client";
import { Badge } from "@/src/components/ui/badge";

const SAMPLE_STORES = [
	{
		label: "Amazon.in Bestsellers",
		href: "https://www.amazon.in/gp/bestsellers",
	},
	{
		label: "Flipkart",
		href: "https://www.flipkart.com",
	},
	{
		label: "Blinkit",
		href: "https://blinkit.com",
	},
] as const;

export function ExtWelcomeView() {
	const searchParams = useSearchParams();
	const rawVersion = searchParams.get("v")?.trim() ?? "";
	const version = rawVersion.slice(0, 32);

	const { data: session } = authClient.useSession();
	const [mounted, setMounted] = useState(false);
	const [extensionInstalled, setExtensionInstalled] = useState(false);
	const [checkedExtension, setCheckedExtension] = useState(false);

	useEffect(() => {
		setMounted(true);
		let active = true;
		void detectDaamExtension().then((result) => {
			if (!active) return;
			setExtensionInstalled(result.installed);
			setCheckedExtension(true);
		});
		return () => {
			active = false;
		};
	}, []);

	const isSignedIn = mounted && Boolean(session?.user);

	return (
		<main className="mx-auto flex w-full max-w-[540px] flex-1 flex-col justify-center px-5 py-12 sm:px-6">
			<section className="liquid-glass-strong w-full rounded-[28px] p-8 sm:p-9">
				<div className="mb-5 flex flex-wrap items-center justify-between gap-2">
					<div className="btn-dark-pill size-10 !p-0 pointer-events-none" aria-hidden="true">
						<Check className="size-4" strokeWidth={2.4} />
					</div>

					<div className="flex flex-wrap items-center gap-2">
						{version && <Badge variant="secondary">v{version}</Badge>}
						{checkedExtension && (
							<Badge
								variant="outline"
								className={
									extensionInstalled
										? "border-positive/30 bg-positive/12 text-positive dark:border-positive/35 dark:bg-positive/15"
										: undefined
								}
							>
								{extensionInstalled ? "Extension active" : "Extension ready"}
							</Badge>
						)}
					</div>
				</div>

				<h1 className="font-display text-[28px] sm:text-[32px] font-semibold leading-tight tracking-[-0.025em] ink-primary mb-2">
					Thank you for installing Daam.
				</h1>
				<p className="text-[14.5px] ink-secondary leading-relaxed mb-6">
					Daam checks 90-day price history anonymously while you browse. No account is
					required, and private checkout, cart, or prescription pages are never read.
				</p>

				<div className="subtle-glass rounded-[20px] p-4 mb-6 flex items-start gap-3.5">
					<div className="size-8 rounded-full liquid-glass flex items-center justify-center shrink-0 mt-0.5 ink-primary">
						<Pin className="size-4" aria-hidden="true" />
					</div>
					<div className="text-[13px] leading-relaxed">
						<div className="font-semibold ink-primary mb-0.5">
							Pin Daam to your toolbar
						</div>
						<p className="ink-secondary">
							Click the Extensions puzzle icon in Chrome&apos;s top-right bar and pin
							Daam for one-click status checks while you shop.
						</p>
					</div>
				</div>

				<Link
					href={isSignedIn ? "/" : "/auth/sign-in"}
					className="btn-dark-pill w-full h-[46px] px-6 text-[14px] no-underline"
				>
					<span>{isSignedIn ? "Open Search" : "Sign in / Create account"}</span>
					<span aria-hidden="true">→</span>
				</Link>

				<div className="mt-6 pt-5 border-t hairline-border">
					<p className="text-xs font-semibold uppercase tracking-wider ink-muted mb-3">
						Try it on a live store
					</p>
					<div className="flex flex-wrap gap-2">
						{SAMPLE_STORES.map((store) => (
							<a
								key={store.href}
								href={store.href}
								target="_blank"
								rel="noopener noreferrer"
								className="btn-light-pill h-[36px] px-3.5 text-[12.5px] no-underline"
							>
								<span>{store.label}</span>
								<ExternalLink className="size-3.5 opacity-70" aria-hidden="true" />
							</a>
						))}
					</div>
				</div>
			</section>
		</main>
	);
}
