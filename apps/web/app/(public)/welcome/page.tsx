"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, Pin, Search } from "lucide-react";
import { detectDaamExtension } from "@/lib/extension";
import { REPO_URL } from "@/src/landing/links";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";
import { Separator } from "@/src/components/ui/separator";

export default function WelcomePage() {
	const [extensionInstalled, setExtensionInstalled] = useState(false);
	const [checked, setChecked] = useState(false);

	useEffect(() => {
		let active = true;
		void detectDaamExtension().then((result) => {
			if (!active) return;
			setExtensionInstalled(result.installed);
			setChecked(true);
		});
		return () => {
			active = false;
		};
	}, []);

	return (
		<main className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center px-6 py-12 sm:px-10">
			<Card className="w-full">
				<CardContent className="flex flex-col gap-6 p-7 sm:p-10">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<Badge variant="secondary">Daam Extension</Badge>
						{checked && (
							<Badge variant={extensionInstalled ? "default" : "outline"}>
								{extensionInstalled ? "Extension detected" : "Not detected in this browser"}
							</Badge>
						)}
					</div>

					<div>
						<h1 className="font-display text-3xl font-semibold tracking-[-0.025em] text-ink sm:text-4xl">
							{extensionInstalled
								? "Daam is ready in Chrome."
								: "Welcome to Daam."}
						</h1>
						<p className="mt-2.5 text-base leading-relaxed text-ink-secondary">
							{extensionInstalled
								? "Browse any supported product page to see real-time price history verdicts, or search the live catalog below."
								: "Daam is an open-source browser extension and price index. Load the extension from GitHub or explore tracked prices right here."}
						</p>
					</div>

					<Separator />

					<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
						<div className="rounded-2xl border border-hairline bg-surface-subtle/60 p-4">
							<div className="flex items-center gap-2 text-sm font-semibold text-ink">
								<Pin className="size-4 shrink-0" />
								<span>1. Pin Daam to your toolbar</span>
							</div>
							<p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
								Open Chrome&apos;s Extensions menu and pin Daam for quick status checks
								while shopping.
							</p>
						</div>

						<div className="rounded-2xl border border-hairline bg-surface-subtle/60 p-4">
							<div className="flex items-center gap-2 text-sm font-semibold text-ink">
								{extensionInstalled ? (
									<CheckCircle2 className="size-4 shrink-0 text-positive" />
								) : (
									<Search className="size-4 shrink-0" />
								)}
								<span>2. Browse or search live prices</span>
							</div>
							<p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
								Visit supported stores to see deal verdicts inline, or search tracked
								products directly on Daam.
							</p>
						</div>
					</div>

					<div className="flex flex-wrap items-center gap-3 pt-1">
						<Button asChild>
							<Link href="/search">
								<Search />
								<span>Search Live Catalog</span>
							</Link>
						</Button>
						<Button asChild variant="outline">
							<Link href="/data">Inspect Open Data</Link>
						</Button>
						{!extensionInstalled && (
							<Button asChild variant="ghost">
								<a href={REPO_URL} target="_blank" rel="noopener noreferrer">
									<span>Get it on GitHub</span>
									<ExternalLink />
								</a>
							</Button>
						)}
					</div>
				</CardContent>
			</Card>
		</main>
	);
}
