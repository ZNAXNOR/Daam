import Link from "next/link";
import { ISSUES_URL } from "@/src/landing/links";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";
import { Separator } from "@/src/components/ui/separator";

export default function TermsPage() {
	return (
		<main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-6 py-10 sm:px-10 sm:py-12">
			<Card>
				<CardContent className="flex flex-col gap-7 p-7 sm:p-10">
					<div className="flex flex-col gap-2">
						<div>
							<Badge variant="secondary">Terms of Use</Badge>
						</div>
						<h1 className="font-display text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-4xl">
							Terms of Use
						</h1>
						<p className="text-xs text-ink-muted">
							Effective December 2026 · Applies to the Daam Web Application &amp; Browser
							Extension
						</p>
					</div>

					<Separator />

					<section className="flex flex-col gap-2">
						<h2 className="text-base font-semibold text-ink">
							1. Discovery-Only Platform (Non-Seller Role)
						</h2>
						<p className="text-sm leading-relaxed text-ink-secondary">
							Daam is an independent shopping search and price-comparison utility. Daam
							does not sell, stock, manufacture, ship, dispense, or fulfill any products,
							medicines, or diagnostic lab tests displayed on the platform. Every order,
							payment, delivery, cancellation, warranty claim, and return occurs
							exclusively between you and the third-party retailer under that
							retailer&apos;s own terms and policies.
						</p>
					</section>

					<section className="flex flex-col gap-2">
						<h2 className="text-base font-semibold text-ink">
							2. Dynamic Pricing &amp; Availability Disclaimer
						</h2>
						<p className="text-sm leading-relaxed text-ink-secondary">
							Retail prices, shipping fees, coupon discounts, delivery ETAs, and stock
							availability change frequently. Daam displays the latest observed snapshot
							with a timestamp where available, but makes no guarantee that a listed
							price or stock status will match checkout. Always confirm the final payable
							amount and delivery window directly on the retailer&apos;s site before
							placing an order.
						</p>
					</section>

					<section className="flex flex-col gap-2">
						<h2 className="text-base font-semibold text-ink">
							3. Transparent Link Disclosure
						</h2>
						<p className="text-sm leading-relaxed text-ink-secondary">
							Daam is an independent open-source project and is not affiliated with,
							endorsed by, or sponsored by any marketplace. Offers and historical metrics
							are ordered strictly by objective criteria such as price and availability—never
							by paid placement.
						</p>
					</section>

					<section className="flex flex-col gap-2">
						<h2 className="text-base font-semibold text-ink">
							4. Trademarks &amp; Acceptable Use
						</h2>
						<p className="text-sm leading-relaxed text-ink-secondary">
							Retailer names, brand marks, and product titles belong to their respective
							owners and are shown solely for factual identification and price
							comparison. You agree not to misuse Daam, disrupt service availability, or
							attempt automated abuse against Daam endpoints.
						</p>
					</section>

					<section className="flex flex-col gap-2">
						<h2 className="text-base font-semibold text-ink">
							5. Changes &amp; Limitation of Liability
						</h2>
						<p className="text-sm leading-relaxed text-ink-secondary">
							Daam is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo;
							basis without warranties of any kind. To the fullest extent permitted by
							applicable law, Daam is not liable for pricing discrepancies, merchant
							fulfillment issues, or indirect losses arising from use of the service.
						</p>
					</section>

					<Separator />

					<div className="flex flex-wrap items-center justify-between gap-4">
						<p className="text-sm text-ink-secondary">
							Contact &amp; issue reporting:{" "}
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
								<Link href="/privacy">Privacy Policy</Link>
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
