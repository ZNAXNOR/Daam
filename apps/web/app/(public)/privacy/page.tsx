import Link from "next/link";
import { ISSUES_URL } from "@/src/landing/links";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";
import { Separator } from "@/src/components/ui/separator";

export default function PrivacyPage() {
	return (
		<main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-6 py-10 sm:px-10 sm:py-12">
			<Card>
				<CardContent className="flex flex-col gap-7 p-7 sm:p-10">
					<div className="flex flex-col gap-2">
						<div>
							<Badge variant="secondary">Privacy Policy</Badge>
						</div>
						<h1 className="font-display text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-4xl">
							Privacy Policy &amp; Data Protection Disclosure
						</h1>
						<p className="text-xs text-ink-muted">
							Effective December 2026 · Applies to the Daam Web Application &amp; Browser
							Extension · Aligned with India&apos;s DPDP Act, 2023 &amp; Chrome Web Store
							User Data Policy
						</p>
					</div>

					<Separator />

					<section className="flex flex-col gap-2">
						<h2 className="text-base font-semibold text-ink">1. Plain-English Overview</h2>
						<p className="text-sm leading-relaxed text-ink-secondary">
							Daam is an open-source price-intelligence tool designed to verify retail
							discounts without tracking you. The browser extension operates with{" "}
							<strong className="font-semibold text-ink">
								no mandatory account, zero ad-tracking cookies, zero personal browsing
								history tracking, and zero GPS or reverse-geocoding calls
							</strong>
							. Optional Daam Web accounts (via Neon Managed Better Auth) are used solely
							if you choose to sign in on the web hub.
						</p>
					</section>

					<section className="flex flex-col gap-3">
						<h2 className="text-base font-semibold text-ink">
							2. What Daam Processes (Public Catalog Observations Only)
						</h2>
						<div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
							<div className="rounded-2xl border border-hairline bg-surface-subtle/60 p-4">
								<h3 className="text-sm font-semibold text-ink">
									A. Anonymous Product &amp; Price Snapshots
								</h3>
								<p className="mt-1 text-sm leading-relaxed text-ink-secondary">
									When you browse supported e-commerce, quick-commerce, pharmacy, or
									diagnostic lab product pages with the extension active, Daam records
									only public catalog fields: canonical product ID, title, selling price,
									MRP, stock status, and marketplace identifier.
								</p>
							</div>
							<div className="rounded-2xl border border-hairline bg-surface-subtle/60 p-4">
								<h3 className="text-sm font-semibold text-ink">
									B. Local Extension Storage
								</h3>
								<p className="mt-1 text-sm leading-relaxed text-ink-secondary">
									Cached selector configurations and anonymous extension install UUIDs
									used solely for rate-limiting and self-healing diagnostics stay inside{" "}
									<code className="font-mono text-xs text-ink">chrome.storage.local</code>
									. Uninstalling the extension removes them immediately.
								</p>
							</div>
							<div className="rounded-2xl border border-hairline bg-surface-subtle/60 p-4 sm:col-span-2">
								<h3 className="text-sm font-semibold text-ink">
									C. Optional Daam Web Account &amp; PIN Codes (Opt-In Only)
								</h3>
								<p className="mt-1 text-sm leading-relaxed text-ink-secondary">
									If you optionally sign in on the Daam web app via Email &amp; Password
									or Google OAuth (powered by Neon Managed Better Auth), Daam stores your
									display name, email address, optional profile avatar URL, and active
									session records solely to provide your account and{" "}
									<code className="font-mono text-xs text-ink">/profile</code> controls.
									Optional PIN codes and delivery addresses are stored only when
									explicitly entered by a signed-in user, can be cleared or deleted anytime
									from <code className="font-mono text-xs text-ink">/profile</code>, and
									are never sent to extension telemetry. If you click the opt-in{" "}
									<strong className="font-semibold text-ink">Detect PIN</strong> button,
									your browser coordinates are used ephemerally server-side solely to
									resolve a 6-digit PIN code and are immediately discarded without being
									stored. Signed-in users may also save products to their{" "}
									<code className="font-mono text-xs text-ink">/cart</code> and customize
									an optional public{" "}
									<code className="font-mono text-xs text-ink">/u/[handle]</code> Profile
									Pass (which can be switched to private anytime from{" "}
									<code className="font-mono text-xs text-ink">/profile</code>). You can
									also pause or enable anonymous price contributions (
									<code className="font-mono text-xs text-ink">POST</code>) per store
									anytime from <code className="font-mono text-xs text-ink">/profile</code>;
									those toggles are stored locally in your browser extension while deal
									verdicts (<code className="font-mono text-xs text-ink">GET</code>) remain
									available on every store.
								</p>
							</div>
						</div>
					</section>

					<section className="flex flex-col gap-2">
						<h2 className="text-base font-semibold text-ink">
							3. Information Daam Strictly Never Collects
						</h2>
						<ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-secondary">
							<li>
								General web browsing history, search engine history, or activity on
								unsupported tabs.
							</li>
							<li>
								Mandatory user accounts or personal browsing profiles for using the
								extension.
							</li>
							<li>
								GPS coordinates, device location history, or reverse-geocoding lookups.
							</li>
							<li>
								Payment cards, UPI IDs, billing details, or private checkout pages.
							</li>
							<li>
								Client-side privacy guards explicitly exclude private routes including
								shopping carts, checkouts, order history, account settings, prescriptions,
								and medical/lab reports.
							</li>
						</ul>
					</section>

					<Separator />

					<div className="flex flex-wrap items-center justify-between gap-4">
						<p className="text-sm text-ink-secondary">
							Questions or privacy reports:{" "}
							<a
								href={ISSUES_URL}
								target="_blank"
								rel="noopener noreferrer"
								className="font-medium text-ink underline-offset-4 hover:underline"
							>
								GitHub Issues
							</a>
						</p>
						<div className="flex flex-wrap items-center gap-2.5">
							<Button asChild variant="outline">
								<Link href="/terms">Terms of Use</Link>
							</Button>
							<Button asChild>
								<Link href="/search">Back to Search</Link>
							</Button>
						</div>
					</div>
				</CardContent>
			</Card>
		</main>
	);
}
