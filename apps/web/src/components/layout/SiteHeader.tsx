"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu } from "lucide-react";
import {
	SITE_CTA_LINK,
	SITE_PRIMARY_LINKS,
	SITE_SECONDARY_LINKS,
} from "@/src/config/navigation";
import { Button } from "@/src/components/ui/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@/src/components/ui/sheet";

export function SiteHeader() {
	const [mobileOpen, setMobileOpen] = useState(false);

	return (
		<header className="sticky top-0 z-40 border-b border-hairline bg-canvas/85 backdrop-blur-md">
			<div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6 sm:px-10">
				<Link
					href="/"
					className="font-display text-3xl font-semibold leading-none tracking-[-0.025em] text-ink no-underline"
					aria-label="Daam home"
				>
					Daam
				</Link>

				<nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
					{SITE_PRIMARY_LINKS.map((item) => (
						<Link
							key={item.href}
							href={item.href}
							className="text-sm font-medium text-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
						>
							{item.label}
						</Link>
					))}
					<Button asChild variant="outline">
						<a
							href={SITE_CTA_LINK.href}
							target="_blank"
							rel="noopener noreferrer"
						>
							{SITE_CTA_LINK.label}
						</a>
					</Button>
				</nav>

				<div className="flex items-center gap-2 md:hidden">
					<Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
						<SheetTrigger asChild>
							<Button variant="outline" size="icon" aria-label="Open navigation menu">
								<Menu />
							</Button>
						</SheetTrigger>
						<SheetContent>
							<SheetHeader>
								<SheetTitle>Daam</SheetTitle>
								<SheetDescription className="sr-only">
									Primary navigation menu
								</SheetDescription>
							</SheetHeader>

							<nav aria-label="Mobile navigation" className="mt-4 flex flex-col gap-3">
								{SITE_PRIMARY_LINKS.map((item) => (
									<Link
										key={item.href}
										href={item.href}
										onClick={() => setMobileOpen(false)}
										className="rounded-lg px-2 py-2 text-base font-medium text-ink transition hover:bg-surface-subtle"
									>
										{item.label}
									</Link>
								))}

								<Button asChild variant="outline" className="mt-2 w-full">
									<a
										href={SITE_CTA_LINK.href}
										target="_blank"
										rel="noopener noreferrer"
										onClick={() => setMobileOpen(false)}
									>
										{SITE_CTA_LINK.label}
									</a>
								</Button>

								<div className="my-2 border-t border-hairline" />

								<div className="flex flex-col gap-1">
									{SITE_SECONDARY_LINKS.map((item) => (
										<Link
											key={item.href}
											href={item.href}
											onClick={() => setMobileOpen(false)}
											className="rounded-lg px-2 py-1.5 text-sm text-ink-secondary transition hover:bg-surface-subtle hover:text-ink"
										>
											{item.label}
										</Link>
									))}
								</div>
							</nav>
						</SheetContent>
					</Sheet>
				</div>
			</div>
		</header>
	);
}
