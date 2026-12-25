import Link from "next/link";
import { REPO_URL } from "@/src/landing/links";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";
import { Separator } from "@/src/components/ui/separator";

export default function AboutPage() {
	return (
		<main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-6 py-10 sm:px-10 sm:py-12">
			<Card>
				<CardContent className="flex flex-col gap-8 p-7 sm:p-10">
					<div className="flex flex-col gap-3">
						<div>
							<Badge variant="secondary">About Daam</Badge>
						</div>
						<h1 className="font-display text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-4xl">
							One independent price-intelligence layer for Indian commerce.
						</h1>
						<p className="max-w-2xl text-base leading-relaxed text-ink-secondary">
							Online shopping is fragmented across marketplaces, quick-commerce apps,
							online pharmacies, and diagnostic labs. Comparing prices—or checking whether
							a strikethrough discount is genuine—often means juggling tabs and sponsored
							placements. <strong className="font-semibold text-ink">Daam</strong> is an
							open-source browser extension and public price index built to make real price
							history transparent.
						</p>
					</div>

					<Separator />

					<section className="flex flex-col gap-4">
						<h2 className="text-lg font-semibold text-ink">How Daam Works</h2>
						<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
							<div className="rounded-2xl border border-hairline bg-surface-subtle/60 p-5">
								<p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
									01 · Multi-Vertical Search
								</p>
								<h3 className="mt-1.5 text-sm font-semibold text-ink">
									Unified Catalog Lookup
								</h3>
								<p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
									Search across E-commerce, Quick Commerce, Pharmacy, and Diagnostic Lab
									Tests from one place using canonical store identifiers and observed
									listings.
								</p>
							</div>

							<div className="rounded-2xl border border-hairline bg-surface-subtle/60 p-5">
								<p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
									02 · Fake-Discount Detection
								</p>
								<h3 className="mt-1.5 text-sm font-semibold text-ink">
									Write-on-Change Price History
								</h3>
								<p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
									Every tracked price change is recorded with timestamps so you can
									compare today&apos;s deal price against observed historical lows,
									medians, and inflated MRPs.
								</p>
							</div>

							<div className="rounded-2xl border border-hairline bg-surface-subtle/60 p-5">
								<p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
									03 · Privacy by Architecture
								</p>
								<h3 className="mt-1.5 text-sm font-semibold text-ink">
									Zero Accounts, Zero Ad Tracking
								</h3>
								<p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
									Daam works without user accounts, login walls, or personal browsing
									profiles. Private checkout, cart, order, and prescription pages are
									strictly excluded.
								</p>
							</div>

							<div className="rounded-2xl border border-hairline bg-surface-subtle/60 p-5">
								<p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
									04 · Open Price Index
								</p>
								<h3 className="mt-1.5 text-sm font-semibold text-ink">
									Publicly Auditable Data
								</h3>
								<p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
									Inspect live catalog metrics, preview recent observations, and
									download structured JSON or CSV samples directly from the Open Data
									page.
								</p>
							</div>
						</div>
					</section>

					<Separator />

					<div className="flex flex-wrap items-center justify-between gap-4">
						<a
							href={REPO_URL}
							target="_blank"
							rel="noopener noreferrer"
							className="text-sm font-medium text-ink underline-offset-4 hover:underline"
						>
							View source on GitHub →
						</a>
						<div className="flex flex-wrap items-center gap-2.5">
							<Button asChild variant="outline">
								<Link href="/data">Inspect Open Data</Link>
							</Button>
							<Button asChild>
								<Link href="/search">Explore Live Search</Link>
							</Button>
						</div>
					</div>
				</CardContent>
			</Card>
		</main>
	);
}
