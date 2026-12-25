import Link from "next/link";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";

export default function NotFound() {
	return (
		<main className="mx-auto flex w-full max-w-xl flex-1 items-center justify-center px-6 py-16">
			<Card className="w-full p-8 text-center sm:p-10">
				<CardContent className="flex flex-col items-center gap-3 p-0">
					<span className="font-display text-5xl font-semibold leading-none text-ink">
						404
					</span>
					<h1 className="mt-1 text-xl font-semibold tracking-tight text-ink sm:text-2xl">
						Page not found
					</h1>
					<p className="max-w-sm text-sm leading-relaxed text-ink-secondary">
						This link may have moved, expired, or never existed. Head back to Daam to
						explore tracked prices.
					</p>
					<div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
						<Button asChild variant="outline">
							<Link href="/">Back to Home</Link>
						</Button>
						<Button asChild>
							<Link href="/search">Search Catalog</Link>
						</Button>
					</div>
				</CardContent>
			</Card>
		</main>
	);
}
