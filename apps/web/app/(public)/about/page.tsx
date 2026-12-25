import type { Metadata } from "next";
import Link from "next/link";
import { Faq } from "@/src/landing/Faq";
import { HowItWorks } from "@/src/landing/HowItWorks";
import { WhyTrustIt } from "@/src/landing/WhyTrustIt";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";

export const metadata: Metadata = {
	title: "About — Daam",
	description:
		"Learn how Daam checks real price history, why you can trust its verdicts, and answers to common questions.",
};

export default function AboutPage() {
	return (
		<main className="flex flex-1 flex-col bg-canvas text-ink">
			<section className="mx-auto w-full max-w-7xl px-6 pt-10 pb-2 sm:px-10 sm:pt-14">
				<div className="flex flex-col gap-3">
					<div>
						<Badge variant="secondary">About Daam</Badge>
					</div>
					<h1 className="font-display text-4xl font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-5xl">
						Honest price history, built in the open.
					</h1>
					<p className="max-w-2xl text-base leading-relaxed text-ink-secondary sm:text-lg">
						Daam compares today&apos;s listing price against observed 90-day history so you
						can tell real discounts from inflated list prices—with zero ad tracking or
						pay-to-rank bias.
					</p>
				</div>
			</section>

			<HowItWorks />
			<WhyTrustIt />
			<Faq />

			<section className="mx-auto w-full max-w-7xl px-6 pb-20 sm:px-10">
				<Card>
					<CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
						<div>
							<h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-ink">
								Ready to check a price?
							</h2>
							<p className="mt-1 text-sm text-ink-secondary">
								Search tracked products or inspect the public price index.
							</p>
						</div>
						<div className="flex flex-wrap items-center gap-2.5">
							<Button asChild variant="outline">
								<Link href="/data">Explore Open Data</Link>
							</Button>
							<Button asChild>
								<Link href="/">Search Catalog</Link>
							</Button>
						</div>
					</CardContent>
				</Card>
			</section>
		</main>
	);
}
